import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  UserRejectedRequestError,
} from "viem";
import { fr } from "../i18n/fr";

/** Erreur dont le message est déjà destiné à l'utilisateur (vérification faite par l'application). */
export class ErreurMetier extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurMetier";
  }
}

const messagesContrat: Record<string, string> = fr.erreursContrat;

/** Traduit l'erreur d'une transaction en un message français pour l'utilisateur. */
export function traduireErreur(erreur: unknown): string {
  if (erreur instanceof ErreurMetier) return erreur.message;

  if (erreur instanceof BaseError) {
    if (erreur.walk((e) => e instanceof UserRejectedRequestError)) return fr.erreursContrat.refusee;
    if (erreur.walk((e) => e instanceof InsufficientFundsError)) return fr.erreursContrat.fondsInsuffisants;

    const revert = erreur.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const nom = revert.data?.errorName;
      return (nom && messagesContrat[nom]) || fr.erreursContrat.inconnue;
    }
  }

  return fr.erreursContrat.echecReseau;
}

/** Vrai si l'erreur est un refus du contrat pour cette erreur nommée. */
export function estErreurContrat(erreur: unknown, nom: string): boolean {
  if (!(erreur instanceof BaseError)) return false;
  const revert = erreur.walk((e) => e instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError && revert.data?.errorName === nom;
}
