import { createHash, randomBytes } from "node:crypto";
import type { Base } from "./db.ts";
import type { Envoyer } from "./email.ts";

const DUREE_MS = 24 * 60 * 60 * 1000;
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export async function demanderConfirmation(base: Base, envoyer: Envoyer, origine: string, adresse: string, email: string) {
  const jeton = randomBytes(32).toString("base64url");
  await base.user.update({
    where: { adresse },
    data: { emailJeton: empreinte(jeton), emailJetonExpireLe: new Date(Date.now() + DUREE_MS) },
  });
  // Aucun texte saisi par un utilisateur dans le message : il ne peut pas servir à de l'hameçonnage.
  await envoyer({
    a: email,
    sujet: "Confirmez votre adresse e-mail FlexiPay",
    texte: "Confirmez votre adresse pour recevoir les notifications FlexiPay. Le lien est valable 24 heures.",
    bouton: { libelle: "Confirmer mon adresse", url: `${origine}/api/email/confirmer?jeton=${jeton}` },
    note: "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
  });
}

/** Vrai si le lien est valable. Il ne sert qu'une fois. */
export async function confirmerEmail(base: Base, jeton: string | undefined) {
  if (!jeton) return false;
  const { count } = await base.user.updateMany({
    where: { emailJeton: empreinte(jeton), emailJetonExpireLe: { gt: new Date() } },
    data: { emailVerifie: true, emailJeton: null, emailJetonExpireLe: null },
  });
  return count === 1;
}
