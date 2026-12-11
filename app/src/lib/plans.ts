/** Logique pure des plans : pas de React ni de réseau, donc testable seule. */

export type Etat = "Actif" | "Solde" | "EnLitige" | "Termine" | "Annule";

/** Ordre de l'énumération `Etat` dans le contrat. */
const ETATS: readonly Etat[] = ["Actif", "Solde", "EnLitige", "Termine", "Annule"];

export type Plan = {
  id: bigint;
  client: `0x${string}`;
  marchand: `0x${string}`;
  montantTotal: bigint;
  montantVerse: bigint;
  nbEcheances: number;
  echeancesPayees: number;
  /** Timestamp Unix en secondes. */
  dateLimite: bigint;
  etat: Etat;
  hashDossier: `0x${string}`;
};

export type Role = "client" | "marchand";

/** Résultat brut de `plans(id)` : les 9 sorties du getter public, dans l'ordre de la structure. */
export type PlanBrut = readonly [
  `0x${string}`,
  `0x${string}`,
  bigint,
  bigint,
  number,
  number,
  bigint,
  number,
  `0x${string}`,
];

export function lirePlan(id: bigint, brut: PlanBrut): Plan {
  const [client, marchand, montantTotal, montantVerse, nbEcheances, echeancesPayees, dateLimite, etat, hashDossier] =
    brut;
  const etatNom = ETATS[etat];
  if (!etatNom) throw new Error(`État de plan inconnu : ${etat}`);
  return {
    id,
    client,
    marchand,
    montantTotal,
    montantVerse,
    nbEcheances,
    echeancesPayees,
    dateLimite,
    etat: etatNom,
    hashDossier,
  };
}

/** Les rôles que `adresse` joue dans ce plan (le contrat interdit d'être les deux). */
export function rolesDans(plan: Plan, adresse: string): Role[] {
  const a = adresse.toLowerCase();
  const roles: Role[] = [];
  if (plan.client.toLowerCase() === a) roles.push("client");
  if (plan.marchand.toLowerCase() === a) roles.push("marchand");
  return roles;
}

/** Part du montant total déjà versée, de 0 à 100 (entier). */
export function progression(plan: Plan): number {
  if (plan.montantTotal === 0n) return 0;
  return Number((plan.montantVerse * 100n) / plan.montantTotal);
}

/** Montant de chaque échéance : la dernière absorbe le reste de la division entière. */
export function montantsEcheances(montantTotal: bigint, nbEcheances: number): bigint[] {
  if (nbEcheances <= 0) return [];
  const base = montantTotal / BigInt(nbEcheances);
  const montants = Array<bigint>(nbEcheances).fill(base);
  montants[nbEcheances - 1] = montantTotal - base * BigInt(nbEcheances - 1);
  return montants;
}

/** Vrai si la date limite est passée alors que le plan peut encore recevoir des paiements. */
export function enRetard(plan: Plan, maintenantSecondes: bigint): boolean {
  return plan.etat === "Actif" && maintenantSecondes > plan.dateLimite;
}

/** Plus récents d'abord. */
export function trierRecentsDabord(plans: Plan[]): Plan[] {
  return [...plans].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}

/** Base de calcul des points de base du contrat (10 000 = 100 %). */
const BASE_BPS = 10_000n;

/**
 * Ce que produit l'annulation d'un plan actif, calculé comme le contrat :
 * pénalité = versé × bps / 10 000 (arrondie vers le bas), le reste est remboursé.
 * `bps` est lu sur le contrat (`PENALITE_BPS`) pour ne jamais diverger de lui.
 */
export function calculerAnnulation(montantVerse: bigint, bps: bigint): { penalite: bigint; remboursement: bigint } {
  const penalite = (montantVerse * bps) / BASE_BPS;
  return { penalite, remboursement: montantVerse - penalite };
}

export type ActionPlan = "payer" | "annuler" | "confirmerLivraison" | "ouvrirLitige" | "trancher";

/**
 * Les actions que `roles` (et l'arbitre) peuvent tenter sur ce plan, d'après les règles du contrat.
 * La pause du contrat et la date limite se traitent à part : elles bloquent sans changer ce qui est permis.
 */
export function actionsPossibles(plan: Plan, roles: Role[], estArbitre: boolean): ActionPlan[] {
  const actions: ActionPlan[] = [];
  const client = roles.includes("client");
  const marchand = roles.includes("marchand");

  if (client && plan.etat === "Actif") actions.push("payer", "annuler");
  if (client && plan.etat === "Solde") actions.push("confirmerLivraison");
  if ((client || marchand) && plan.etat === "Solde") actions.push("ouvrirLitige");
  if (estArbitre && plan.etat === "EnLitige") actions.push("trancher");
  return actions;
}

/**
 * Identifiants à lire sur la blockchain pour afficher les plans d'un compte.
 * Avec l'index de l'API : ses plans connus, plus ceux trop récents pour être indexés.
 * Sans lui : tous les plans. Dans les deux cas, au plus `max`, les plus récents.
 */
export function idsALire(
  total: bigint,
  index: { nbIndexes: bigint; ids: bigint[] } | null,
  max: bigint,
): { ids: bigint[]; tronque: boolean } {
  const connus = index ? index.ids.filter((id) => id < total && id < index.nbIndexes) : [];
  const depart = index && index.nbIndexes < total ? index.nbIndexes : index ? total : 0n;
  const premier = total - depart > max ? total - max : depart;

  const ids = [...connus].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (let i = premier; i < total; i++) ids.push(i);

  const enTrop = ids.length - Number(max);
  return { ids: enTrop > 0 ? ids.slice(enTrop) : ids, tronque: premier > depart || enTrop > 0 };
}
