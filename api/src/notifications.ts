import { formatUnits } from "viem";
import type { Base } from "./db.ts";
import type { Envoyer, Message } from "./email.ts";

const JOUR_S = 86_400;
const ESSAIS_MAX = 5;

export interface OptionsNotifications {
  contrat: string;
  origine: string;
  maintenant?: Date;
}

type Prevue = { cle: string; adresse: string; message: Message };

const stt = (montant: { toFixed(n: number): string }) => formatUnits(BigInt(montant.toFixed(0)), 6).replace(".", ",");

/** Les messages à envoyer à cet instant, déjà envoyés compris. */
async function prevoir(base: Base, { contrat, origine, maintenant = new Date() }: OptionsNotifications) {
  const abonnes = await base.user.findMany({
    where: { notificationMail: true, emailVerifie: true, email: { not: null } },
    select: { adresse: true, email: true },
  });
  const emails = new Map(abonnes.map((u) => [u.adresse, u.email!]));
  const adresses = [...emails.keys()];
  const prevues: Prevue[] = [];
  if (adresses.length === 0) return prevues;

  // Date limite : un rappel au client à 7 jours, un autre à 1 jour.
  const secondes = Math.floor(maintenant.getTime() / 1000);
  const plans = await base.plan.findMany({
    where: {
      contrat,
      etat: "Actif",
      client: { in: adresses },
      dateLimite: { gt: secondes, lte: secondes + 7 * JOUR_S },
    },
  });
  for (const p of plans) {
    const seuil = Number(p.dateLimite) - secondes <= JOUR_S ? 1 : 7;
    const date = new Date(Number(p.dateLimite) * 1000).toLocaleDateString("fr-FR", {
      dateStyle: "long",
      timeZone: "UTC",
    });
    const reste = p.nbEcheances - p.echeancesPayees;
    prevues.push({
      cle: `limite:${contrat}:${p.planId}:${seuil}:${p.client}`,
      adresse: p.client,
      message: {
        a: emails.get(p.client)!,
        sujet: `FlexiPay : date limite proche pour le plan #${p.planId}`,
        texte: `Il reste ${reste} échéance(s) à payer sur le plan #${p.planId}, avant le ${date}.
Après cette date, le contrat refusera les paiements.`,
        bouton: { libelle: "Voir le plan", url: `${origine}/plans/${p.planId}` },
      },
    });
  }

  // Paiements des dernières 24 heures : pas de message pour l'historique ancien.
  const echeances = await base.echeance.findMany({
    where: {
      contrat,
      payeeLe: { gte: new Date(maintenant.getTime() - JOUR_S * 1000) },
      plan: { OR: [{ client: { in: adresses } }, { marchand: { in: adresses } }] },
    },
    include: { plan: true },
  });
  for (const e of echeances) {
    for (const adresse of [e.plan.client, e.plan.marchand]) {
      const a = emails.get(adresse);
      if (!a) continue;
      prevues.push({
        cle: `paiement:${contrat}:${e.planId}:${e.numero}:${adresse}`,
        adresse,
        message: {
          a,
          sujet: `FlexiPay : paiement enregistré sur le plan #${e.planId}`,
          texte: `L'échéance ${e.numero}/${e.plan.nbEcheances} du plan #${e.planId} a été payée : ${stt(e.montant)} STT.
Les fonds restent en séquestre jusqu'à la confirmation de livraison.`,
          bouton: { libelle: "Voir le plan", url: `${origine}/plans/${e.planId}` },
        },
      });
    }
  }
  return prevues;
}

/** Envoie ce qui ne l'a pas encore été. Un échec est retenté au passage suivant. */
export async function envoyerNotifications(base: Base, envoyer: Envoyer, options: OptionsNotifications) {
  let envoyees = 0;
  const erreurs: string[] = [];
  for (const { cle, adresse, message } of await prevoir(base, options)) {
    const suivi = await base.notification.upsert({ where: { cle }, create: { cle, adresse }, update: {} });
    if (suivi.envoyeeLe || suivi.essais >= ESSAIS_MAX) continue;
    try {
      await envoyer(message);
      await base.notification.update({ where: { cle }, data: { envoyeeLe: new Date(), essais: { increment: 1 } } });
      envoyees++;
    } catch (erreur) {
      await base.notification.update({ where: { cle }, data: { essais: { increment: 1 } } });
      erreurs.push((erreur as Error).message);
    }
  }
  return { envoyees, erreurs };
}

/** Vérifie chaque minute. Renvoie la fonction d'arrêt. Suppose une seule instance de l'API. */
export function demarrerNotifications(
  base: Base,
  envoyer: Envoyer,
  options: OptionsNotifications & {
    pret: () => boolean;
    journal: { error(message: string): void };
    intervalleMs?: number;
  },
) {
  const { pret, journal, intervalleMs = 60_000, ...reste } = options;
  let enCours: Promise<void> | undefined;

  const minuterie = setInterval(() => {
    if (enCours || !pret()) return;
    enCours = envoyerNotifications(base, envoyer, reste)
      .then(({ erreurs }) => erreurs.forEach((e) => journal.error(`Notification : ${e}`)))
      .catch((e: Error) => journal.error(`Notifications : ${e.message}`))
      .finally(() => (enCours = undefined));
  }, intervalleMs);

  return async () => {
    clearInterval(minuterie);
    await enCours;
  };
}
