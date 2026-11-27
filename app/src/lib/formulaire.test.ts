import { describe, expect, it } from "vitest";
import {
  lireDateLimite,
  lireMontant,
  validerNouveauPlan,
  type ChampsNouveauPlan,
} from "./formulaire";

const MOI = "0xf766903abA505fc3D4f84f929694733A0945ab42";
const MARCHAND = "0x6b5Ec6BaD49f36b7776208816adC60789f9a24bD";
// 1er janvier 2026, midi UTC : repère fixe pour tous les tests
const MAINTENANT = 1_767_268_800n;

function champs(surcharges: Partial<ChampsNouveauPlan> = {}): ChampsNouveauPlan {
  return {
    marchand: MARCHAND,
    montant: "1000",
    nbEcheances: "4",
    dateLimite: "2026-03-15",
    description: "Facture scolarité 2026-2027",
    reference: "",
    ...surcharges,
  };
}

const valider = (c: ChampsNouveauPlan) =>
  validerNouveauPlan(c, { adresse: MOI, maintenantSecondes: MAINTENANT });

describe("lireMontant", () => {
  it("convertit en unités à 6 décimales", () => {
    expect(lireMontant("1000")).toBe(1_000_000_000n);
    expect(lireMontant("250.5")).toBe(250_500_000n);
    expect(lireMontant("0.000001")).toBe(1n);
  });

  it("accepte la virgule française", () => {
    expect(lireMontant("250,5")).toBe(250_500_000n);
    expect(lireMontant("  12 ")).toBe(12_000_000n);
  });

  it("refuse les formats invalides", () => {
    for (const mauvais of ["", "abc", "-5", "1.2.3", "1,0000001", "1e6", "0x10", " "]) {
      expect(lireMontant(mauvais)).toBeNull();
    }
  });
});

describe("lireDateLimite", () => {
  it("renvoie la fin du jour, en secondes", () => {
    const attendu = BigInt(Math.floor(new Date(2026, 2, 15, 23, 59, 59).getTime() / 1000));
    expect(lireDateLimite("2026-03-15")).toBe(attendu);
  });

  it("refuse les dates inexistantes et les formats invalides", () => {
    for (const mauvais of ["2026-02-31", "2026-13-01", "15/03/2026", "", "2026-3-5"]) {
      expect(lireDateLimite(mauvais)).toBeNull();
    }
  });
});

describe("validerNouveauPlan", () => {
  it("accepte un formulaire correct et calcule les valeurs du contrat", () => {
    const r = valider(champs());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeurs.marchand).toBe(MARCHAND);
    expect(r.valeurs.montantTotal).toBe(1_000_000_000n);
    expect(r.valeurs.nbEcheances).toBe(4);
    expect(r.valeurs.dateLimite > MAINTENANT).toBe(true);
    expect(r.valeurs.hashDossier).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("refuse un marchand invalide, nul ou identique au client", () => {
    for (const marchand of ["", "0x123", "pas-une-adresse"]) {
      const r = valider(champs({ marchand }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erreurs.marchand).toBeDefined();
    }
    const nul = valider(champs({ marchand: "0x0000000000000000000000000000000000000000" }));
    expect(nul.ok).toBe(false);

    // Même adresse que le client, quelle que soit la casse : le contrat la refuse (AdresseInvalide)
    const moi = valider(champs({ marchand: MOI.toLowerCase() }));
    expect(moi.ok).toBe(false);
    if (!moi.ok) expect(moi.erreurs.marchand).toMatch(/différente/);
  });

  it("refuse un nombre d'échéances hors de 1 à 255", () => {
    for (const nbEcheances of ["0", "256", "-1", "2.5", "", "abc"]) {
      const r = valider(champs({ nbEcheances }));
      expect(r.ok, `nbEcheances=${nbEcheances}`).toBe(false);
    }
    expect(valider(champs({ nbEcheances: "1" })).ok).toBe(true);
    expect(valider(champs({ nbEcheances: "255", montant: "1000" })).ok).toBe(true);
  });

  it("refuse un montant nul ou trop petit pour le nombre d'échéances", () => {
    expect(valider(champs({ montant: "0" })).ok).toBe(false);
    // 0.000003 = 3 unités pour 4 échéances : le contrat exigerait au moins 1 unité chacune
    const r = valider(champs({ montant: "0.000003", nbEcheances: "4" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.montant).toMatch(/trop petit/);
    expect(valider(champs({ montant: "0.000004", nbEcheances: "4" })).ok).toBe(true);
  });

  it("refuse une date passée ou trop lointaine", () => {
    const passee = valider(champs({ dateLimite: "2025-12-31" }));
    expect(passee.ok).toBe(false);
    if (!passee.ok) expect(passee.erreurs.dateLimite).toMatch(/futur/);

    const lointaine = valider(champs({ dateLimite: "2036-01-01" }));
    expect(lointaine.ok).toBe(false);
    if (!lointaine.ok) expect(lointaine.erreurs.dateLimite).toMatch(/5 ans/);
  });

  it("exige une description raisonnable", () => {
    expect(valider(champs({ description: "ab" })).ok).toBe(false);
    expect(valider(champs({ description: "x".repeat(501) })).ok).toBe(false);
    expect(valider(champs({ reference: "x".repeat(101) })).ok).toBe(false);
  });

  it("signale toutes les erreurs à la fois", () => {
    const r = valider(champs({ marchand: "", montant: "", nbEcheances: "", dateLimite: "", description: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erreurs).sort()).toEqual(
      ["dateLimite", "description", "marchand", "montant", "nbEcheances"].sort(),
    );
  });

  it("l'empreinte du dossier ne dépend pas des espaces superflus", () => {
    const a = valider(champs({ description: "  Facture   scolarité " }));
    const b = valider(champs({ description: "Facture scolarité" }));
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(a.valeurs.hashDossier).toBe(b.valeurs.hashDossier);
  });
});
