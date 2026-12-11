import Fastify, { type FastifyServerOptions } from "fastify";
import type { Base } from "./db.ts";
import { routesComptes } from "./routes.ts";

export interface Dependances {
  /** Rejette si la base ne répond pas. */
  verifierBase: () => Promise<unknown>;
  /** Connexion et profils. Absent dans les tests qui n'ont pas de base. */
  comptes?: { base: Base; origine: string };
}

export function creerApp({ verifierBase, comptes }: Dependances, options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  app.get("/health", async (requete, reponse) => {
    try {
      await verifierBase();
      return { statut: "ok", base: "ok" };
    } catch (erreur) {
      requete.log.error(erreur, "Base de données injoignable");
      return reponse.code(503).send({ statut: "degrade", base: "injoignable" });
    }
  });

  if (comptes) app.register(routesComptes, comptes);

  return app;
}
