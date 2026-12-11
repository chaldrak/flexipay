import Fastify, { type FastifyServerOptions } from "fastify";

export interface Dependances {
  /** Rejette si la base ne répond pas. */
  verifierBase: () => Promise<unknown>;
}

export function creerApp({ verifierBase }: Dependances, options: FastifyServerOptions = {}) {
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

  return app;
}
