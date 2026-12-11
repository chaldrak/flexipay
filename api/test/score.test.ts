import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerApp } from "../src/app.ts";
import { paiementEchelonneAddress } from "../src/contracts/PaiementEchelonne.ts";
import { creerBase } from "../src/db.ts";
import { calculerScore, type PlanNote } from "../src/score.ts";
import { URL_TEST } from "./base-de-test.ts";

const maintenant = 1_000n;
const plan = (etat: PlanNote["etat"], payees: number, dateLimite = 2_000n): PlanNote => ({
  etat,
  nbEcheances: 4,
  echeancesPayees: payees,
  dateLimite,
});

describe("calculerScore", () => {
  it("ne note pas un compte sans historique", () => {
    expect(calculerScore([], maintenant).score).toBeNull();
    expect(calculerScore([plan("Actif", 2)], maintenant)).toMatchObject({ score: null, enCours: 1 });
  });

  it.each(["Solde", "EnLitige", "Termine", "Annule"] as const)(
    "compte comme réussi un plan entièrement payé (%s)",
    (etat) => {
      expect(calculerScore([plan(etat, 4)], maintenant)).toMatchObject({ score: 100, reussis: 1 });
    },
  );

  it("pénalise une annulation", () => {
    expect(calculerScore([plan("Annule", 2)], maintenant)).toMatchObject({ score: 0, annules: 1 });
  });

  it("pénalise une date limite dépassée, même sans action du client", () => {
    expect(calculerScore([plan("Actif", 3, 999n)], maintenant)).toMatchObject({ score: 0, expires: 1 });
  });

  it("laisse sa chance jusqu'à la date limite incluse", () => {
    expect(calculerScore([plan("Actif", 3, maintenant)], maintenant).enCours).toBe(1);
  });

  it("arrondit sur l'ensemble des plans jugés", () => {
    const plans = [plan("Termine", 4), plan("Termine", 4), plan("Annule", 1), plan("Actif", 1)];
    expect(calculerScore(plans, maintenant)).toEqual({ score: 67, reussis: 2, annules: 1, expires: 0, enCours: 1 });
  });
});

describe("GET /score/:adresse", () => {
  const base = creerBase(URL_TEST);
  const contrat = paiementEchelonneAddress.toLowerCase();
  const client = "0x" + "a".repeat(40);
  const marchand = "0x" + "b".repeat(40);
  const app = () => creerApp({ verifierBase: async () => 1, comptes: { base, origine: "http://localhost:5173" } });

  beforeEach(async () => {
    await base.echeance.deleteMany();
    await base.plan.deleteMany();
    await base.plan.create({
      data: {
        contrat,
        planId: 0n,
        client,
        marchand,
        montantTotal: "100",
        nbEcheances: 2,
        echeancesPayees: 2,
        etat: "Termine",
        dateLimite: "2000000000",
        hashDossier: "0x" + "d".repeat(64),
        creeLe: new Date(),
      },
    });
  });
  afterAll(() => base.$disconnect());

  it("est public et accepte une adresse en majuscules", async () => {
    const r = await app().inject({ method: "GET", url: `/score/0x${"A".repeat(40)}` });
    expect(r.json()).toMatchObject({ adresse: client, score: 100, reussis: 1 });
  });

  it("ne note que les plans où l'adresse est client", async () => {
    const r = await app().inject({ method: "GET", url: `/score/${marchand}` });
    expect(r.json().score).toBeNull();
  });

  it("refuse une adresse invalide", async () => {
    expect((await app().inject({ method: "GET", url: "/score/abc" })).statusCode).toBe(400);
  });
});
