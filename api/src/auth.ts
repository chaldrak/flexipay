import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { isAddressEqual, recoverMessageAddress, type Hex } from "viem";
import { parseSiweMessage, validateSiweMessage } from "viem/siwe";
import type { Base } from "./db.ts";

export const CHAIN_ID = 11155111; // Sepolia
export const DUREE_NONCE_MS = 5 * 60 * 1000;
export const DUREE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
export const COOKIE = "flexipay_session";

const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

/**
 * Vérifie un message SIWE signé. Renvoie l'adresse (en minuscules), ou le motif du refus
 * (destiné aux journaux du serveur).
 * Seuls les comptes classiques (MetaMask) sont pris en charge, pas les wallets contrats.
 */
export async function verifierSignature(
  base: Base,
  origine: string,
  message: string,
  signature: Hex,
): Promise<{ adresse: string } | { motif: string }> {
  const champs = parseSiweMessage(message);
  const { address, nonce, uri, chainId, issuedAt } = champs;
  if (!address || !nonce || !uri || !issuedAt) return { motif: "message incomplet" };

  const maintenant = new Date();
  if (chainId !== CHAIN_ID) return { motif: `réseau ${chainId} au lieu de ${CHAIN_ID}` };
  if (!URL.canParse(uri) || new URL(uri).origin !== origine) {
    return { motif: `signature faite pour ${uri}, alors que APP_ORIGIN vaut ${origine}` };
  }
  if (!validateSiweMessage({ message: champs, domain: new URL(origine).host, time: maintenant })) {
    return { motif: "domaine différent ou message expiré" };
  }
  // `issuedAt` invalide donne NaN, que la comparaison rejette aussi.
  if (!(Math.abs(maintenant.getTime() - issuedAt.getTime()) <= DUREE_NONCE_MS)) {
    return { motif: "message trop ancien : vérifier l'heure de l'appareil" };
  }

  try {
    const signataire = await recoverMessageAddress({ message, signature });
    if (!isAddressEqual(signataire, address)) return { motif: "signature d'un autre compte" };
  } catch {
    return { motif: "signature illisible" };
  }

  // Suppression atomique : deux requêtes avec le même nonce ne peuvent pas réussir toutes les deux.
  const { count } = await base.nonce.deleteMany({ where: { valeur: nonce, expireLe: { gt: maintenant } } });
  return count === 1 ? { adresse: address.toLowerCase() } : { motif: "nonce inconnu, expiré ou déjà utilisé" };
}

export async function ouvrirSession(base: Base, adresse: string) {
  const jeton = randomBytes(32).toString("base64url");
  const expireLe = new Date(Date.now() + DUREE_SESSION_MS);
  await base.user.upsert({ where: { adresse }, create: { adresse }, update: {} });
  await base.session.create({ data: { empreinte: empreinte(jeton), adresse, expireLe } });
  return { jeton, expireLe };
}

export async function lireSession(base: Base, requete: FastifyRequest) {
  const jeton = requete.cookies[COOKIE];
  if (!jeton) return null;
  return base.session.findFirst({
    where: { empreinte: empreinte(jeton), expireLe: { gt: new Date() } },
    include: { user: true },
  });
}

export async function fermerSession(base: Base, requete: FastifyRequest, reponse: FastifyReply) {
  const jeton = requete.cookies[COOKIE];
  if (jeton) await base.session.deleteMany({ where: { empreinte: empreinte(jeton) } });
  reponse.clearCookie(COOKIE, { path: "/" });
}
