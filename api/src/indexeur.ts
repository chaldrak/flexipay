import type { Base } from "./db.ts";
import type { Prisma } from "./generated/prisma/client.ts";

type Args = {
  PlanCree: {
    planId: bigint;
    client: string;
    marchand: string;
    montantTotal: bigint;
    nbEcheances: number;
    dateLimite: bigint;
    hashDossier: string;
  };
  EcheancePayee: { planId: bigint; numero: number; montant: bigint };
  PlanSolde: { planId: bigint };
  LivraisonConfirmee: { planId: bigint; montantMarchand: bigint };
  PlanAnnule: { planId: bigint; remboursement: bigint; penalite: bigint };
  LitigeOuvert: { planId: bigint; par: string };
  LitigeTranche: { planId: bigint; enFaveurDuMarchand: boolean };
};

const SUIVIS: Record<keyof Args, true> = {
  PlanCree: true,
  EcheancePayee: true,
  PlanSolde: true,
  LivraisonConfirmee: true,
  PlanAnnule: true,
  LitigeOuvert: true,
  LitigeTranche: true,
};

export const estSuivi = (nom: string): nom is keyof Args => Object.hasOwn(SUIVIS, nom);

export type EvenementChaine = {
  [N in keyof Args]: {
    nom: N;
    args: Args[N];
    bloc: bigint;
    transaction: string;
    indexJournal: number;
    horodatage: Date;
  };
}[keyof Args];

export interface Source {
  dernierBloc(): Promise<bigint>;
  /** Événements des blocs `de` à `a` inclus. */
  evenements(de: bigint, a: bigint): Promise<EvenementChaine[]>;
}

export interface Options {
  contrat: string;
  blocDepart: bigint;
  /** Blocs récents ignorés : ils peuvent encore être réorganisés. */
  confirmations?: bigint;
  tailleLot?: bigint;
}

const LOT_MINIMAL = 10n;

/**
 * Rattrape la chaîne depuis le dernier bloc traité. Chaque lot est enregistré en une
 * transaction : après une coupure, on reprend sans trou ni doublon.
 */
export async function rattraper(base: Base, source: Source, options: Options) {
  const { contrat, blocDepart, confirmations = 5n } = options;
  let taille = options.tailleLot ?? 10_000n;

  const tete = await source.dernierBloc();
  const cible = tete - confirmations;
  const etat = await base.indexerState.findUnique({ where: { contrat } });
  let dernier = etat?.dernierBloc ?? blocDepart - 1n;

  while (dernier < cible) {
    const de = dernier + 1n;
    const a = de + taille - 1n < cible ? de + taille - 1n : cible;

    let evenements: EvenementChaine[];
    try {
      evenements = await source.evenements(de, a);
    } catch (erreur) {
      // Beaucoup de RPC limitent la plage de blocs : on réessaie plus petit.
      if (taille <= LOT_MINIMAL) throw erreur;
      taille = taille / 4n > LOT_MINIMAL ? taille / 4n : LOT_MINIMAL;
      continue;
    }

    // L'ordre compte : un paiement suppose que le plan a été créé.
    evenements.sort((x, y) => Number(x.bloc - y.bloc) || x.indexJournal - y.indexJournal);

    await base.$transaction(
      async (tx) => {
        for (const e of evenements) await appliquer(tx, contrat, e);
        await tx.indexerState.upsert({
          where: { contrat },
          create: { contrat, dernierBloc: a },
          update: { dernierBloc: a },
        });
      },
      { timeout: 60_000 },
    );
    dernier = a;
  }

  return { dernierBlocTraite: dernier, retard: tete - dernier };
}

async function appliquer(tx: Prisma.TransactionClient, contrat: string, e: EvenementChaine) {
  const { planId } = e.args;
  const { count } = await tx.evenement.createMany({
    data: {
      transaction: e.transaction,
      indexJournal: e.indexJournal,
      contrat,
      bloc: e.bloc,
      nom: e.nom,
      planId,
      // JSON ne connaît pas les bigint.
      donnees: JSON.parse(JSON.stringify(e.args, (_, v) => (typeof v === "bigint" ? v.toString() : v))),
    },
    skipDuplicates: true,
  });
  if (count === 0) return; // déjà appliqué

  const where = { contrat_planId: { contrat, planId } };
  switch (e.nom) {
    case "PlanCree":
      await tx.plan.create({
        data: {
          contrat,
          planId,
          client: e.args.client.toLowerCase(),
          marchand: e.args.marchand.toLowerCase(),
          montantTotal: e.args.montantTotal.toString(),
          nbEcheances: e.args.nbEcheances,
          dateLimite: e.args.dateLimite.toString(),
          hashDossier: e.args.hashDossier,
          creeLe: e.horodatage,
        },
      });
      break;
    case "EcheancePayee":
      await tx.echeance.create({
        data: {
          contrat,
          planId,
          numero: e.args.numero,
          montant: e.args.montant.toString(),
          payeeLe: e.horodatage,
          transaction: e.transaction,
        },
      });
      await tx.plan.update({
        where,
        data: { echeancesPayees: e.args.numero, montantVerse: { increment: e.args.montant.toString() } },
      });
      break;
    case "PlanSolde":
      await tx.plan.update({ where, data: { etat: "Solde" } });
      break;
    case "LivraisonConfirmee":
      await tx.plan.update({ where, data: { etat: "Termine" } });
      break;
    case "PlanAnnule":
      await tx.plan.update({ where, data: { etat: "Annule" } });
      break;
    case "LitigeOuvert":
      await tx.plan.update({ where, data: { etat: "EnLitige" } });
      break;
    case "LitigeTranche":
      await tx.plan.update({ where, data: { etat: e.args.enFaveurDuMarchand ? "Termine" : "Annule" } });
      break;
  }
}

export interface Indexeur {
  etat(): { dernierBlocTraite: string | null; retard: string | null };
  arreter(): Promise<void>;
}

interface Journal {
  info(message: string): void;
  error(message: string): void;
}

/** Rattrape au démarrage, puis recommence toutes les `intervalleMs`. */
export function demarrerIndexeur(
  base: Base,
  source: Source,
  { journal, intervalleMs = 15_000, ...options }: Options & { journal: Journal; intervalleMs?: number },
): Indexeur {
  let etat: ReturnType<Indexeur["etat"]> = { dernierBlocTraite: null, retard: null };
  let arrete = false;
  let minuterie: NodeJS.Timeout | undefined;
  let enCours = Promise.resolve();

  async function passe() {
    try {
      const r = await rattraper(base, source, options);
      if (etat.dernierBlocTraite === null) journal.info(`Indexeur à jour au bloc ${r.dernierBlocTraite}`);
      etat = { dernierBlocTraite: r.dernierBlocTraite.toString(), retard: r.retard.toString() };
    } catch (erreur) {
      // Le message complet de viem contient l'URL du RPC, donc parfois une clé d'API.
      const e = erreur as Error & { shortMessage?: string };
      journal.error(`Indexeur : ${e.shortMessage ?? e.message}`);
    }
    if (!arrete) minuterie = setTimeout(() => (enCours = passe()), intervalleMs);
  }

  enCours = passe();

  return {
    etat: () => etat,
    async arreter() {
      arrete = true;
      clearTimeout(minuterie);
      await enCours;
    },
  };
}
