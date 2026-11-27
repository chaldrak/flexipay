import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { parseEventLogs } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { paiementEchelonneAbi, paiementEchelonneAddress } from "../contracts/PaiementEchelonne";
import { stableTestAbi, stableTestAddress } from "../contracts/StableTest";
import { fr } from "../i18n/fr";
import { ErreurMetier, estErreurContrat, traduireErreur } from "../lib/erreurs";
import { montantsEcheances, type Plan } from "../lib/plans";
import type { ValeursNouveauPlan } from "../lib/formulaire";

/** Où en est l'action en cours : ce que l'utilisateur doit voir à l'écran. */
export type Etape =
  | { phase: "inactif" }
  | { phase: "signature"; libelle: string }
  | { phase: "confirmation"; libelle: string; hash: `0x${string}` }
  | { phase: "succes"; message: string }
  | { phase: "erreur"; message: string };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useTransactions() {
  const { address } = useAccount();
  const client = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const queryClient = useQueryClient();
  const [etape, setEtape] = useState<Etape>({ phase: "inactif" });

  type Requete = Parameters<typeof writeContractAsync>[0];

  /**
   * Une transaction : simulation (les refus du contrat sont détectés AVANT d'ouvrir MetaMask),
   * signature, puis attente de la confirmation.
   */
  async function transaction(libelle: string, preparer: () => Promise<Requete>) {
    if (!client) throw new ErreurMetier(fr.erreursContrat.echecReseau);
    setEtape({ phase: "signature", libelle });
    const requete = await preparer();
    const hash = await writeContractAsync(requete);
    setEtape({ phase: "confirmation", libelle, hash });
    const recu = await client.waitForTransactionReceipt({ hash });
    if (recu.status !== "success") throw new ErreurMetier(fr.erreursContrat.echecChaine);
    return recu;
  }

  /** Enveloppe commune : état de l'action, traduction des erreurs, rafraîchissement des données. */
  async function executer<T>(message: string, action: () => Promise<T>): Promise<T | null> {
    try {
      const resultat = await action();
      setEtape({ phase: "succes", message });
      await queryClient.invalidateQueries();
      return resultat;
    } catch (erreur) {
      setEtape({ phase: "erreur", message: traduireErreur(erreur) });
      return null;
    }
  }

  /** Crée un plan. Renvoie son identifiant, ou `null` en cas d'échec. */
  async function creerPlan(valeurs: ValeursNouveauPlan): Promise<bigint | null> {
    return executer(fr.transaction.succesCreation, async () => {
      if (!client || !address) throw new ErreurMetier(fr.erreursContrat.echecReseau);

      const recu = await transaction(fr.transaction.creation, async () => {
        const { request } = await client.simulateContract({
          account: address,
          address: paiementEchelonneAddress,
          abi: paiementEchelonneAbi,
          functionName: "creerPlan",
          args: [
            valeurs.marchand,
            valeurs.montantTotal,
            valeurs.nbEcheances,
            valeurs.dateLimite,
            valeurs.hashDossier,
          ],
        });
        return request as Requete;
      });

      const [evenement] = parseEventLogs({
        abi: paiementEchelonneAbi,
        logs: recu.logs,
        eventName: "PlanCree",
      });
      return evenement?.args.planId ?? null;
    });
  }

  /**
   * Paie la prochaine échéance. Si l'autorisation de dépense est insuffisante, demande d'abord
   * un `approve` du RESTE À PAYER du plan (jamais un montant illimité).
   */
  async function payerEcheance(plan: Plan): Promise<boolean> {
    const fait = await executer(fr.transaction.succesPaiement, async () => {
      if (!client || !address) throw new ErreurMetier(fr.erreursContrat.echecReseau);

      const montant = montantsEcheances(plan.montantTotal, plan.nbEcheances)[plan.echeancesPayees];
      if (montant === undefined) throw new ErreurMetier(fr.erreursContrat.EtatInvalide);

      const [solde, autorisation] = await Promise.all([
        client.readContract({
          address: stableTestAddress,
          abi: stableTestAbi,
          functionName: "balanceOf",
          args: [address],
        }),
        client.readContract({
          address: stableTestAddress,
          abi: stableTestAbi,
          functionName: "allowance",
          args: [address, paiementEchelonneAddress],
        }),
      ]);
      if (solde < montant) throw new ErreurMetier(fr.erreursContrat.ERC20InsufficientBalance);

      if (autorisation < montant) {
        const resteAPayer = plan.montantTotal - plan.montantVerse;
        await transaction(fr.transaction.autorisation, async () => {
          const { request } = await client.simulateContract({
            account: address,
            address: stableTestAddress,
            abi: stableTestAbi,
            functionName: "approve",
            args: [paiementEchelonneAddress, resteAPayer],
          });
          return request as Requete;
        });
      }

      await transaction(fr.transaction.paiement, async () => {
        // Juste après un approve, certains nœuds RPC n'ont pas encore le nouveau bloc :
        // la simulation peut échouer à tort. On réessaie quelques fois avant d'abandonner.
        for (let tentative = 1; ; tentative++) {
          try {
            const { request } = await client.simulateContract({
              account: address,
              address: paiementEchelonneAddress,
              abi: paiementEchelonneAbi,
              functionName: "payerEcheance",
              args: [plan.id],
            });
            return request as Requete;
          } catch (erreur) {
            const retardRpc = estErreurContrat(erreur, "ERC20InsufficientAllowance");
            if (!retardRpc || tentative >= 4) throw erreur;
            await pause(2000);
          }
        }
      });
      return true;
    });
    return fait === true;
  }

  /**
   * Action simple : une seule transaction, précédée de sa simulation.
   * `simuler` décrit l'appel de façon typée ; les refus du contrat sont traduits avant la signature.
   */
  async function action(
    libelle: string,
    succes: string,
    simuler: (compte: `0x${string}`) => Promise<{ request: unknown }>,
  ): Promise<boolean> {
    const fait = await executer(succes, async () => {
      if (!client || !address) throw new ErreurMetier(fr.erreursContrat.echecReseau);
      await transaction(libelle, async () => (await simuler(address)).request as Requete);
      return true;
    });
    return fait === true;
  }

  const appeler = <F extends "confirmerLivraison" | "annuler" | "ouvrirLitige">(
    nom: F,
    plan: Plan,
    libelle: string,
    succes: string,
  ) =>
    action(libelle, succes, (compte) =>
      client!.simulateContract({
        account: compte,
        address: paiementEchelonneAddress,
        abi: paiementEchelonneAbi,
        functionName: nom,
        args: [plan.id],
      } as never),
    );

  return {
    etape,
    reinitialiser: () => setEtape({ phase: "inactif" }),
    creerPlan,
    payerEcheance,
    confirmerLivraison: (plan: Plan) =>
      appeler("confirmerLivraison", plan, fr.transaction.livraison, fr.transaction.succesLivraison),
    annuler: (plan: Plan) => appeler("annuler", plan, fr.transaction.annulation, fr.transaction.succesAnnulation),
    ouvrirLitige: (plan: Plan) => appeler("ouvrirLitige", plan, fr.transaction.litige, fr.transaction.succesLitige),
    trancher: (plan: Plan, enFaveurDuMarchand: boolean) =>
      action(fr.transaction.arbitrage, fr.transaction.succesArbitrage, (compte) =>
        client!.simulateContract({
          account: compte,
          address: paiementEchelonneAddress,
          abi: paiementEchelonneAbi,
          functionName: "trancher",
          args: [plan.id, enFaveurDuMarchand],
        }),
      ),
    mettreEnPause: () =>
      action(fr.transaction.pause, fr.transaction.succesPause, (compte) =>
        client!.simulateContract({
          account: compte,
          address: paiementEchelonneAddress,
          abi: paiementEchelonneAbi,
          functionName: "pause",
        }),
      ),
    reprendre: () =>
      action(fr.transaction.reprise, fr.transaction.succesReprise, (compte) =>
        client!.simulateContract({
          account: compte,
          address: paiementEchelonneAddress,
          abi: paiementEchelonneAbi,
          functionName: "unpause",
        }),
      ),
  };
}
