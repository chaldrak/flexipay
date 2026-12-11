import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerApp } from "../src/app.ts";
import { COOKIE, ouvrirSession } from "../src/auth.ts";
import { paiementEchelonneAddress } from "../src/contracts/PaiementEchelonne.ts";
import { creerBase } from "../src/db.ts";
import { URL_TEST } from "./base-de-test.ts";

const base = creerBase(URL_TEST);
const contrat = paiementEchelonneAddress.toLowerCase();
const adresse = () => privateKeyToAccount(generatePrivateKey()).address.toLowerCase();
const moi = adresse();
const autre = adresse();
const tiers = adresse();
let app: ReturnType<typeof creerApp>;
let cookies: Record<string, string>;

function plan(planId: bigint, client: string, marchand: string, adresseContrat = contrat) {
  return base.plan.create({
    data: {
      contrat: adresseContrat,
      planId,
      client,
      marchand,
      montantTotal: "100000000000000000000",
      nbEcheances: 2,
      dateLimite: "2000000000",
      hashDossier: "0x" + "d".repeat(64),
      creeLe: new Date(),
    },
  });
}

beforeEach(async () => {
  await base.echeance.deleteMany();
  await base.plan.deleteMany();
  await base.evenement.deleteMany();
  await base.session.deleteMany();
  await base.user.deleteMany();
  app = creerApp({ verifierBase: async () => 1, comptes: { base, origine: "http://localhost:5173" } });
  cookies = { [COOKIE]: (await ouvrirSession(base, moi)).jeton };

  await plan(0n, moi, autre);
  await plan(1n, autre, tiers);
  await plan(2n, autre, moi);
  await plan(7n, moi, autre, "0x" + "e".repeat(40)); // ancien contrat
});
afterAll(() => base.$disconnect());

const lire = (url: string) => app.inject({ method: "GET", url, cookies });
const ids = (r: { json(): any }) => r.json().plans.map((p: { id: string }) => p.id);

describe("GET /plans", () => {
  it("exige une session", async () => {
    expect((await app.inject({ method: "GET", url: "/plans" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/plans/0" })).statusCode).toBe(401);
  });

  it("ne renvoie que mes plans sur le contrat actuel", async () => {
    const r = await lire("/plans");
    expect(ids(r)).toEqual(["2", "0"]);
    expect(r.json().nbPlansIndexes).toBe("3");
  });

  it("filtre par rôle", async () => {
    expect(ids(await lire("/plans?role=client"))).toEqual(["0"]);
    expect(ids(await lire("/plans?role=marchand"))).toEqual(["2"]);
    expect((await lire("/plans?role=arbitre")).statusCode).toBe(400);
  });

  it("ne perd pas de précision sur les montants", async () => {
    expect((await lire("/plans")).json().plans[0].montantTotal).toBe("100000000000000000000");
  });
});

describe("GET /plans/:id", () => {
  it("donne le détail d'un de mes plans", async () => {
    const r = await lire("/plans/0");
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ id: "0", echeances: [], evenements: [] });
  });

  it("cache le plan d'autrui comme un plan inexistant", async () => {
    expect((await lire("/plans/1")).statusCode).toBe(404);
    expect((await lire("/plans/99")).statusCode).toBe(404);
  });

  it("refuse un identifiant invalide", async () => {
    expect((await lire("/plans/abc")).statusCode).toBe(400);
  });
});
