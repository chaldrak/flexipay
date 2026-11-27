import { keccak256, toBytes } from "viem";
import { describe, expect, it } from "vitest";
import { hashDossier, normaliserTexte, serialiserDossier } from "./dossier";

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
