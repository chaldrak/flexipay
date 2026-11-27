import { useAccount, useReadContract } from "wagmi";
import { paiementEchelonneAddress } from "../contracts/PaiementEchelonne";
import { stableTestAbi, stableTestAddress } from "../contracts/StableTest";
import { useTransactions } from "../hooks/useTransactions";
import { fr } from "../i18n/fr";
import { formaterJeton } from "../lib/format";
import { enRetard, montantsEcheances, type Plan } from "../lib/plans";
import { SuiviTransaction } from "./SuiviTransaction";
import { Alerte, Bouton, Carte } from "./ui";

/** Paiement de la prochaine échéance : réservé au client d'un plan encore actif. */
export function PayerEcheance({ plan, estClient }: { plan: Plan; estClient: boolean }) {
  const { address } = useAccount();
  const { etape, payerEcheance } = useTransactions();

  const montant = montantsEcheances(plan.montantTotal, plan.nbEcheances)[plan.echeancesPayees];

  const solde = useReadContract({
    address: stableTestAddress,
    abi: stableTestAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(address) && estClient },
  });
  const autorisation = useReadContract({
    address: stableTestAddress,
    abi: stableTestAbi,
    functionName: "allowance",
    args: address ? [address, paiementEchelonneAddress] : undefined,
    query: { enabled: Boolean(address) && estClient },
  });

  if (plan.etat !== "Actif" || montant === undefined) return null;

  if (!estClient) {
    return (
      <Carte>
        <p className="text-lavande">{fr.paiement.reserveAuClient}</p>
      </Carte>
    );
  }

  const retard = enRetard(plan, BigInt(Math.floor(Date.now() / 1000)));
  const soldeInsuffisant = solde.data !== undefined && solde.data < montant;
  const autorisationAvant = autorisation.data !== undefined && autorisation.data < montant;
  const enCours = etape.phase === "signature" || etape.phase === "confirmation";
  const bloque = retard || soldeInsuffisant || enCours;

  return (
    <Carte className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{fr.paiement.payer}</h2>
        <p className="text-sm text-lavande">
          {fr.paiement.echeance} {plan.echeancesPayees + 1}/{plan.nbEcheances}
        </p>
      </div>

      <Bouton pleineLargeur disabled={bloque} onClick={() => void payerEcheance(plan)}>
        {fr.paiement.payer} · {formaterJeton(montant)} STT
      </Bouton>

      {retard && <Alerte type="erreur">{fr.paiement.dateDepassee}</Alerte>}
      {!retard && soldeInsuffisant && <Alerte type="erreur">{fr.paiement.soldeInsuffisant}</Alerte>}
      {!retard && !soldeInsuffisant && autorisation.data !== undefined && (
        <p className="text-sm text-lavande">
          {autorisationAvant ? fr.paiement.autorisationAvant : fr.paiement.autorisationSuffisante}
        </p>
      )}

      <SuiviTransaction etape={etape} />
    </Carte>
  );
}
