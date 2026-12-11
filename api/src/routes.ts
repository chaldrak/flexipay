import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import { isAddress } from "viem";
import { generateSiweNonce } from "viem/siwe";
import { z } from "zod";
import { COOKIE, DUREE_NONCE_MS, fermerSession, lireSession, ouvrirSession, verifierSignature } from "./auth.ts";
import type { Base } from "./db.ts";
import type { Envoyer } from "./email.ts";
import { confirmerEmail, demanderConfirmation } from "./confirmation-email.ts";
import { routesPlans } from "./routes-plans.ts";
import type { User } from "./generated/prisma/client.ts";

const corpsVerification = z.strictObject({
  message: z.string().max(2000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

/** Chaîne vide acceptée dans le formulaire : elle efface la valeur. */
const facultatif = <T extends z.ZodType<string>>(schema: T) =>
  z.union([z.literal("").transform(() => null), schema, z.null()]);

const corpsProfil = z.strictObject({
  nomAffichage: facultatif(z.string().trim().min(2).max(100)),
  email: facultatif(z.email().max(254)),
  notificationMail: z.boolean(),
  notificationPush: z.boolean(),
});

const profilPrive = (u: User) => ({
  adresse: u.adresse,
  nomAffichage: u.nomAffichage,
  email: u.email,
  emailVerifie: u.emailVerifie,
  notificationMail: u.notificationMail,
  notificationPush: u.notificationPush,
});

export async function routesComptes(
  app: FastifyInstance,
  { base, origine, envoyer }: { base: Base; origine: string; envoyer?: Envoyer },
) {
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const limite = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  app.post("/auth/nonce", limite, async () => {
    const maintenant = new Date();
    // Ménage au passage : pas besoin d'une tâche planifiée à cette échelle.
    await base.nonce.deleteMany({ where: { expireLe: { lte: maintenant } } });
    await base.session.deleteMany({ where: { expireLe: { lte: maintenant } } });
    const nonce = generateSiweNonce();
    await base.nonce.create({ data: { valeur: nonce, expireLe: new Date(maintenant.getTime() + DUREE_NONCE_MS) } });
    return { nonce };
  });

  app.post("/auth/verify", limite, async (requete, reponse) => {
    const corps = corpsVerification.safeParse(requete.body);
    if (!corps.success) {
      requete.log.warn({ champs: corps.error.issues.map((i) => i.path.join(".")) }, "Connexion : requête invalide");
      return reponse.code(400).send({ erreur: "requete_invalide" });
    }

    const { message, signature } = corps.data;
    const resultat = await verifierSignature(base, origine, message, signature as `0x${string}`);
    if ("motif" in resultat) {
      requete.log.warn(`Connexion refusée : ${resultat.motif}`);
      return reponse.code(401).send({ erreur: "signature_refusee" });
    }
    const { adresse } = resultat;

    const { jeton, expireLe } = await ouvrirSession(base, adresse);
    reponse.setCookie(COOKIE, jeton, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: origine.startsWith("https:"),
      expires: expireLe,
    });
    return profilPrive(await base.user.findUniqueOrThrow({ where: { adresse } }));
  });

  app.post("/auth/logout", async (requete, reponse) => {
    await fermerSession(base, requete, reponse);
    return reponse.code(204).send();
  });

  app.get("/me", async (requete, reponse) => {
    const session = await lireSession(base, requete);
    if (!session) return reponse.code(401).send({ erreur: "non_connecte" });
    return profilPrive(session.user);
  });

  // Limité : chaque enregistrement peut déclencher un e-mail.
  app.put("/me", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (requete, reponse) => {
    const session = await lireSession(base, requete);
    if (!session) return reponse.code(401).send({ erreur: "non_connecte" });

    const corps = corpsProfil.safeParse(requete.body);
    if (!corps.success) {
      const champs = corps.error.issues.map((i) => i.path.join("."));
      return reponse.code(400).send({ erreur: "requete_invalide", champs });
    }
    const { email } = corps.data;
    const change = email !== session.user.email;
    const user = await base.user.update({
      where: { adresse: session.adresse },
      data: { ...corps.data, ...(change && { emailVerifie: false, emailJeton: null, emailJetonExpireLe: null }) },
    });
    // Enregistrer de nouveau une adresse non confirmée renvoie le lien.
    if (envoyer && user.email && !user.emailVerifie) {
      try {
        await demanderConfirmation(base, envoyer, origine, user.adresse, user.email);
      } catch (erreur) {
        requete.log.error(`E-mail de confirmation non envoyé : ${(erreur as Error).message}`);
      }
    }
    return profilPrive(user);
  });

  app.get<{ Querystring: { jeton?: string } }>("/email/confirmer", limite, async (requete, reponse) => {
    const reussi = await confirmerEmail(base, requete.query.jeton);
    return reponse
      .code(reussi ? 200 : 400)
      .type("text/plain; charset=utf-8")
      .send(
        reussi
          ? "Adresse e-mail confirmée. Vous pouvez fermer cette page."
          : "Ce lien n'est plus valable. Enregistrez de nouveau votre profil pour en recevoir un autre.",
      );
  });

  routesPlans(app, base);

  // Public : seulement le nom choisi. Jamais l'e-mail ni les préférences.
  app.get<{ Params: { adresse: string } }>("/profils/:adresse", async (requete, reponse) => {
    const { adresse } = requete.params;
    if (!isAddress(adresse, { strict: false })) return reponse.code(400).send({ erreur: "adresse_invalide" });
    const user = await base.user.findUnique({ where: { adresse: adresse.toLowerCase() } });
    return { adresse: adresse.toLowerCase(), nomAffichage: user?.nomAffichage ?? null };
  });
}
