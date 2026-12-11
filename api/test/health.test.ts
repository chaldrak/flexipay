import { describe, expect, it } from "vitest";
import { creerApp } from "../src/app.ts";
import { lireConfig } from "../src/config.ts";

describe("GET /health", () => {
  it("répond 200 quand la base répond", async () => {
    const app = creerApp({ verifierBase: async () => 1 });
    const reponse = await app.inject({ method: "GET", url: "/health" });
    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toEqual({ statut: "ok", base: "ok" });
  });

  it("répond 503 sans détailler l'erreur quand la base est injoignable", async () => {
    const app = creerApp({
      verifierBase: async () => {
        throw new Error("mot de passe refusé");
      },
    });
    const reponse = await app.inject({ method: "GET", url: "/health" });
    expect(reponse.statusCode).toBe(503);
    expect(reponse.json()).toEqual({ statut: "degrade", base: "injoignable" });
  });
});

describe("configuration", () => {
  it("applique les valeurs par défaut", () => {
    const config = lireConfig({ DATABASE_URL: "postgresql://u:p@localhost:5440/db" });
    expect(config.PORT).toBe(3001);
    expect(config.HOST).toBe("127.0.0.1");
  });

  it("nomme la variable manquante", () => {
    expect(() => lireConfig({})).toThrow("DATABASE_URL");
  });
});
