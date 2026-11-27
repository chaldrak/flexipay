import { keccak256, toBytes } from "viem";

/**
 * Le dossier décrit l'achat (facture, commande…). Seule son empreinte est enregistrée on-chain.
 * Le même dossier doit TOUJOURS donner la même empreinte : la sérialisation est donc canonique.
 */
export type Dossier = {
  description: string;
  reference?: string;
};

/** Version du format : à incrémenter si la sérialisation change un jour. */
const VERSION = 1;

/**
 * Normalise un texte : accents composés (NFC), espaces superposés réduits, bords retirés.
 * Sans la normalisation NFC, « é » saisi de deux façons donnerait deux empreintes différentes.
 */
export function normaliserTexte(texte: string): string {
  return texte.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Sérialisation JSON aux clés triées par ordre alphabétique, sans espaces superflus. */
export function serialiserDossier(dossier: Dossier): string {
  const description = normaliserTexte(dossier.description);
  const reference = normaliserTexte(dossier.reference ?? "");

  // Les clés sont écrites dans l'ordre alphabétique : description, reference, version.
  const objet: Record<string, string | number> = { description };
  if (reference !== "") objet.reference = reference;
  objet.version = VERSION;
  return JSON.stringify(objet);
}

/** Empreinte `keccak256` du dossier sérialisé : c'est la valeur `hashDossier` du contrat. */
export function hashDossier(dossier: Dossier): `0x${string}` {
  return keccak256(toBytes(serialiserDossier(dossier)));
}

/**
 * Le dossier saisi correspond-il à l'empreinte enregistrée ? Comparaison insensible à la casse :
 * l'adresse peut être écrite en majuscules ou minuscules, c'est la même valeur.
 */
export function correspond(dossier: Dossier, hashAttendu: string): boolean {
  return hashDossier(dossier).toLowerCase() === hashAttendu.toLowerCase();
}
