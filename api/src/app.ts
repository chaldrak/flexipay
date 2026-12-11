import Fastify, { type FastifyServerOptions } from "fastify";
import type { Base } from "./db.ts";
import type { Envoyer } from "./email.ts";
import { routesComptes } from "./routes.ts";

export interface Dependances {
  /** Rejette si la base ne répond pas. */
  verifierBase: () => Promise<unknown>;
  /** Avancement de l'indexeur, absent s'il est désactivé. */
  etatIndexeur?: () => { dernierBlocTraite: string | null; retard: string | null };
  /** Connexion et profils. Absent dans les tests qui n'ont pas de base. */
  comptes?: { base: Base; origine: string; envoyer?: Envoyer };
}

export function creerApp({ verifierBase, etatIndexeur, comptes }: Dependances, options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  app.get("/health", async (requete, reponse) => {
    try {
      await verifierBase();
      return { statut: "ok", base: "ok", ...(etatIndexeur && { indexeur: etatIndexeur() }) };
    } catch (erreur) {
      requete.log.error(erreur, "Base de données injoignable");
      return reponse.code(503).send({ statut: "degrade", base: "injoignable" });
    }
  });

  if (comptes) app.register(routesComptes, comptes);

  return app;
}
