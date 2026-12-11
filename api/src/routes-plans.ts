import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { isAddress } from "viem";
import { z } from "zod";
import { lireSession } from "./auth.ts";
import { paiementEchelonneAddress } from "./contracts/PaiementEchelonne.ts";
import type { Base } from "./db.ts";
import type { Plan } from "./generated/prisma/client.ts";
import { calculerScore } from "./score.ts";

const requeteListe = z.object({ role: z.enum(["client", "marchand"]).optional() });

/** Les grands nombres partent en texte : JSON les arrondirait. */
const serialiser = (p: Plan) => ({
  id: p.planId.toString(),
  client: p.client,
  marchand: p.marchand,
  montantTotal: p.montantTotal.toFixed(0),
  montantVerse: p.montantVerse.toFixed(0),
  nbEcheances: p.nbEcheances,
  echeancesPayees: p.echeancesPayees,
  dateLimite: p.dateLimite.toFixed(0),
  etat: p.etat,
  hashDossier: p.hashDossier,
  creeLe: p.creeLe.toISOString(),
});

/**
 * Plans du compte connecté, tels que l'indexeur les connaît. Ils ont quelques blocs
 * de retard : pour agir sur un plan, relire son état sur la blockchain.
 */
export function routesPlans(app: FastifyInstance, base: Base) {
  const contrat = paiementEchelonneAddress.toLowerCase();

  async function adresseConnectee(requete: FastifyRequest, reponse: FastifyReply) {
    const session = await lireSession(base, requete);
    if (!session) await reponse.code(401).send({ erreur: "non_connecte" });
    return session?.adresse;
  }

  // Public : il se recalcule entièrement à partir de la blockchain.
  app.get<{ Params: { adresse: string } }>("/score/:adresse", async (requete, reponse) => {
    if (!isAddress(requete.params.adresse, { strict: false })) {
      return reponse.code(400).send({ erreur: "adresse_invalide" });
    }
    const adresse = requete.params.adresse.toLowerCase();
    const plans = await base.plan.findMany({ where: { contrat, client: adresse } });
    const notes = plans.map((p) => ({ ...p, dateLimite: BigInt(p.dateLimite.toFixed(0)) }));
    return { adresse, ...calculerScore(notes, BigInt(Math.floor(Date.now() / 1000))) };
  });

  app.get("/plans", async (requete, reponse) => {
    const adresse = await adresseConnectee(requete, reponse);
    if (!adresse) return reponse;
    const filtre = requeteListe.safeParse(requete.query);
    if (!filtre.success) return reponse.code(400).send({ erreur: "requete_invalide" });

    const { role } = filtre.data;
    // Le dernier identifiant est lu d'abord : un plan indexé entre les deux requêtes
    // sera au pire signalé deux fois à l'application, jamais oublié.
    const dernier = await base.plan.aggregate({ where: { contrat }, _max: { planId: true } });
    const plans = await base.plan.findMany({
      where: {
        contrat,
        ...(role ? { [role]: adresse } : { OR: [{ client: adresse }, { marchand: adresse }] }),
      },
      orderBy: { planId: "desc" },
    });

    return {
      nbPlansIndexes: dernier._max.planId === null ? "0" : (dernier._max.planId + 1n).toString(),
      plans: plans.map(serialiser),
    };
  });

  app.get<{ Params: { id: string } }>("/plans/:id", async (requete, reponse) => {
    const adresse = await adresseConnectee(requete, reponse);
    if (!adresse) return reponse;
    const { id } = requete.params;
    if (!/^\d{1,18}$/.test(id)) return reponse.code(400).send({ erreur: "requete_invalide" });

    const planId = BigInt(id);
    const plan = await base.plan.findUnique({
      where: { contrat_planId: { contrat, planId } },
      include: { echeances: { orderBy: { numero: "asc" } } },
    });
    // Même réponse pour un plan absent et pour le plan d'autrui.
    if (!plan || (plan.client !== adresse && plan.marchand !== adresse)) {
      return reponse.code(404).send({ erreur: "plan_introuvable" });
    }
    const evenements = await base.evenement.findMany({
      where: { contrat, planId },
      orderBy: [{ bloc: "asc" }, { indexJournal: "asc" }],
    });

    return {
      ...serialiser(plan),
      echeances: plan.echeances.map((e) => ({
        numero: e.numero,
        montant: e.montant.toFixed(0),
        payeeLe: e.payeeLe.toISOString(),
        transaction: e.transaction,
      })),
      evenements: evenements.map((e) => ({ nom: e.nom, bloc: e.bloc.toString(), transaction: e.transaction })),
    };
  });
}
