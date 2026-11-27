import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  UserRejectedRequestError,
  encodeErrorResult,
} from "viem";
import { describe, expect, it } from "vitest";
import { paiementEchelonneAbi } from "../contracts/PaiementEchelonne";
import { stableTestAbi } from "../contracts/StableTest";
import { ErreurMetier, estErreurContrat, traduireErreur } from "./erreurs";

/** Une erreur de simulation telle que viem la produit : un revert emballé dans une BaseError. */
function revert(nom: string, abi: typeof paiementEchelonneAbi | typeof stableTestAbi, args?: unknown[]) {
  const data = encodeErrorResult({ abi, errorName: nom, args } as never);
  const cause = new ContractFunctionRevertedError({ abi, data, functionName: "test" } as never);
  return new BaseError("Execution reverted", { cause });
}

describe("traduireErreur", () => {
  it("traduit les erreurs personnalisées du contrat", () => {
    for (const nom of ["NonAutorise", "EtatInvalide", "DateDepassee", "MontantInvalide", "AdresseInvalide", "PlanInconnu"]) {
      const message = traduireErreur(revert(nom, paiementEchelonneAbi));
      expect(message, nom).not.toMatch(/refusé la transaction/); // pas le message générique
      expect(message.length).toBeGreaterThan(10);
    }
    expect(traduireErreur(revert("NonAutorise", paiementEchelonneAbi))).toMatch(/pas le droit/);
  });

  it("traduit la pause du contrat (erreur d'OpenZeppelin Pausable)", () => {
    expect(traduireErreur(revert("EnforcedPause", paiementEchelonneAbi))).toMatch(/pause/);
  });

  it("traduit une autorisation insuffisante du jeton", () => {
    const e = revert("ERC20InsufficientAllowance", stableTestAbi, [
      "0x4216C14a4b963Ae40b27D288aeD0f660D3fd5704",
      0n,
      250_000_000n,
    ]);
    expect(traduireErreur(e)).toMatch(/autorisation/);
  });

  it("donne un message générique pour une erreur de contrat inconnue", () => {
    const data = "0xdeadbeef" as const;
    const cause = new ContractFunctionRevertedError({ abi: paiementEchelonneAbi, data, functionName: "x" } as never);
    expect(traduireErreur(new BaseError("revert", { cause }))).toMatch(/refusé la transaction/);
  });

  it("reconnaît un refus dans MetaMask, même emballé dans une autre erreur", () => {
    const refus = new UserRejectedRequestError(new Error("User rejected"));
    expect(traduireErreur(refus)).toMatch(/refusée dans MetaMask/);
    expect(traduireErreur(new BaseError("Échec", { cause: refus }))).toMatch(/refusée dans MetaMask/);
  });

  it("reconnaît un manque d'ETH pour les frais", () => {
    expect(traduireErreur(new InsufficientFundsError())).toMatch(/ETH Sepolia/);
  });

  it("renvoie tel quel le message d'une erreur métier de l'application", () => {
    expect(traduireErreur(new ErreurMetier("Solde STT insuffisant."))).toBe("Solde STT insuffisant.");
  });

  it("ne laisse jamais fuir un message technique pour une erreur quelconque", () => {
    expect(traduireErreur(new Error("fetch failed at 0xabc"))).toMatch(/connexion/);
    expect(traduireErreur("n'importe quoi")).toMatch(/connexion/);
    expect(traduireErreur(undefined)).toMatch(/connexion/);
  });
});

describe("estErreurContrat", () => {
  it("identifie une erreur précise du contrat", () => {
    const e = revert("ERC20InsufficientAllowance", stableTestAbi, ["0x4216C14a4b963Ae40b27D288aeD0f660D3fd5704", 0n, 1n]);
    expect(estErreurContrat(e, "ERC20InsufficientAllowance")).toBe(true);
    expect(estErreurContrat(e, "NonAutorise")).toBe(false);
    expect(estErreurContrat(new Error("x"), "NonAutorise")).toBe(false);
  });
});
