import { keccak256, toBytes } from "viem";
import { describe, expect, it } from "vitest";
import { correspond, hashDossier, normaliserTexte, serialiserDossier } from "./dossier";

describe("serialiserDossier", () => {
  it("produit un JSON canonique, clés triées", () => {
    expect(serialiserDossier({ description: "Facture", reference: "F-12" })).toBe(
      '{"description":"Facture","reference":"F-12","version":1}',
    );
  });

  it("omet la référence quand elle est vide ou absente", () => {
    const attendu = '{"description":"Facture","version":1}';
    expect(serialiserDossier({ description: "Facture" })).toBe(attendu);
    expect(serialiserDossier({ description: "Facture", reference: "   " })).toBe(attendu);
  });
});

describe("normaliserTexte", () => {
  it("réduit les espaces et retire les bords", () => {
    expect(normaliserTexte("  Frais   de \n scolarité  ")).toBe("Frais de scolarité");
  });

  it("unifie les accents composés et décomposés", () => {
    const compose = "scolarité"; // é en un seul caractère
    const decompose = "scolarité"; // e + accent combinant
    expect(compose).not.toBe(decompose);
    expect(normaliserTexte(decompose)).toBe(compose);
  });
});

describe("hashDossier", () => {
  it("est l'empreinte keccak256 de la sérialisation canonique", () => {
    const dossier = { description: "Facture scolarité 2026-2027", reference: "F-12" };
    expect(hashDossier(dossier)).toBe(keccak256(toBytes(serialiserDossier(dossier))));
  });

  it("est stable : le même dossier donne toujours la même empreinte", () => {
    const dossier = { description: "Commande équipement" };
    expect(hashDossier(dossier)).toBe(hashDossier({ ...dossier }));
    expect(hashDossier(dossier)).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("ignore les différences d'espaces et d'accents composés", () => {
    const a = hashDossier({ description: "  Frais de   scolarité " });
    const b = hashDossier({ description: "Frais de scolarité" });
    expect(a).toBe(b);
  });

  it("change dès qu'une lettre change", () => {
    expect(hashDossier({ description: "Facture A" })).not.toBe(hashDossier({ description: "Facture B" }));
  });

  it("distingue l'absence de référence d'une référence renseignée", () => {
    expect(hashDossier({ description: "X" })).not.toBe(hashDossier({ description: "X", reference: "1" }));
  });
});

describe("correspond", () => {
  const dossier = { description: "Facture scolarité 2026-2027", reference: "F-12" };
  const hash = hashDossier(dossier);

  it("reconnaît le dossier d'origine", () => {
    expect(correspond(dossier, hash)).toBe(true);
  });

  it("ignore la casse de l'empreinte et les différences d'espaces dans le texte", () => {
    expect(correspond(dossier, hash.toUpperCase().replace("0X", "0x"))).toBe(true);
    expect(correspond({ description: "  Facture   scolarité 2026-2027 ", reference: "F-12" }, hash)).toBe(true);
  });

  it("refuse un dossier modifié, même d'une seule lettre", () => {
    expect(correspond({ ...dossier, description: "Facture scolarité 2026-2028" }, hash)).toBe(false);
    expect(correspond({ ...dossier, reference: "F-13" }, hash)).toBe(false);
    expect(correspond({ description: dossier.description }, hash)).toBe(false);
  });

  it("refuse une empreinte qui n'est pas celle d'un dossier", () => {
    expect(correspond(dossier, "0x" + "0".repeat(64))).toBe(false);
    expect(correspond(dossier, "")).toBe(false);
  });
});
