import { isAddress, parseUnits } from "viem";
import { fr } from "../i18n/fr";
import { hashDossier } from "./dossier";

export type ChampsNouveauPlan = {
  marchand: string;
  montant: string;
  nbEcheances: string;
  /** Format `AAAA-MM-JJ`, tel que le fournit un champ `<input type="date">`. */
  dateLimite: string;
  description: string;
  reference: string;
};

export type ErreursNouveauPlan = Partial<Record<keyof ChampsNouveauPlan, string>>;

export type ValeursNouveauPlan = {
  marchand: `0x${string}`;
  montantTotal: bigint;
  nbEcheances: number;
  dateLimite: bigint;
  hashDossier: `0x${string}`;
};

export type ResultatValidation =
  | { ok: true; valeurs: ValeursNouveauPlan }
  | { ok: false; erreurs: ErreursNouveauPlan };

const ADRESSE_NULLE = "0x0000000000000000000000000000000000000000";
const DECIMALES_JETON = 6;
/** Garde-fou contre une faute de frappe sur l'année (2206 au lieu de 2026). */
const MAX_ANNEES = 5;
const MAX_DESCRIPTION = 500;
const MAX_REFERENCE = 100;

/** « 250,5 » ou « 250.5 » vers des unités du jeton, ou `null` si le format est invalide. */
export function lireMontant(texte: string): bigint | null {
  const propre = texte.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,6})?$/.test(propre)) return null;
  return parseUnits(propre, DECIMALES_JETON);
}

/** `AAAA-MM-JJ` vers le dernier instant de ce jour, en heure locale, en secondes Unix. */
export function lireDateLimite(texte: string): bigint | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texte);
  if (!m) return null;
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(annee, mois - 1, jour, 23, 59, 59);
  // Rejette les dates inexistantes (31 février) que `Date` corrigerait silencieusement.
  if (date.getFullYear() !== annee || date.getMonth() !== mois - 1 || date.getDate() !== jour) return null;
  return BigInt(Math.floor(date.getTime() / 1000));
}

export function validerNouveauPlan(
  champs: ChampsNouveauPlan,
  contexte: { adresse: string; maintenantSecondes: bigint },
): ResultatValidation {
  const e = fr.nouveauPlan.erreurs;
  const erreurs: ErreursNouveauPlan = {};

  // Marchand
  const marchand = champs.marchand.trim();
  if (!isAddress(marchand, { strict: false })) {
    erreurs.marchand = e.marchandInvalide;
  } else if (marchand.toLowerCase() === ADRESSE_NULLE) {
    erreurs.marchand = e.marchandInvalide;
  } else if (marchand.toLowerCase() === contexte.adresse.toLowerCase()) {
    erreurs.marchand = e.marchandIdentique;
  }

  // Nombre d'échéances
  const nbTexte = champs.nbEcheances.trim();
  const nbEcheances = /^\d+$/.test(nbTexte) ? Number(nbTexte) : NaN;
  if (!Number.isInteger(nbEcheances) || nbEcheances < 1 || nbEcheances > 255) {
    erreurs.nbEcheances = e.nbEcheances;
  }

  // Montant
  const montantTotal = lireMontant(champs.montant);
  if (montantTotal === null) {
    erreurs.montant = e.montantFormat;
  } else if (montantTotal === 0n) {
    erreurs.montant = e.montantNul;
  } else if (!erreurs.nbEcheances && montantTotal < BigInt(nbEcheances)) {
    // Le contrat exige au moins une unité par échéance.
    erreurs.montant = e.montantTropPetit;
  }

  // Date limite
  const dateLimite = lireDateLimite(champs.dateLimite);
  if (dateLimite === null) {
    erreurs.dateLimite = e.dateInvalide;
  } else if (dateLimite <= contexte.maintenantSecondes) {
    erreurs.dateLimite = e.datePassee;
  } else if (dateLimite > contexte.maintenantSecondes + BigInt(MAX_ANNEES * 365 * 24 * 3600)) {
    erreurs.dateLimite = e.dateTropLointaine;
  }

  // Dossier
  const description = champs.description.trim();
  if (description.length < 3) erreurs.description = e.descriptionCourte;
  else if (description.length > MAX_DESCRIPTION) erreurs.description = e.descriptionLongue;
  if (champs.reference.trim().length > MAX_REFERENCE) erreurs.reference = e.referenceLongue;

  if (Object.keys(erreurs).length > 0) return { ok: false, erreurs };

  return {
    ok: true,
    valeurs: {
      marchand: marchand as `0x${string}`,
      montantTotal: montantTotal as bigint,
      nbEcheances,
      dateLimite: dateLimite as bigint,
      hashDossier: hashDossier({ description: champs.description, reference: champs.reference }),
    },
  };
}
