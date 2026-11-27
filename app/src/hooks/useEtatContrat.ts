import { useReadContract } from "wagmi";
import { paiementEchelonneAbi, paiementEchelonneAddress } from "../contracts/PaiementEchelonne";

const contrat = { address: paiementEchelonneAddress, abi: paiementEchelonneAbi } as const;
const RAFRAICHIR_MS = 15_000;

/** Le contrat est-il en pause ? (Aucune action n'est alors possible.) */
export function useEnPause() {
  const lecture = useReadContract({
    ...contrat,
    functionName: "paused",
    query: { refetchInterval: RAFRAICHIR_MS },
  });
  return { enPause: lecture.data === true, isLoading: lecture.isLoading };
}

/** `adresse` détient-elle le rôle ARBITRE ? */
export function useEstArbitre(adresse: `0x${string}`) {
  const role = useReadContract({ ...contrat, functionName: "ARBITRE" });
  const detient = useReadContract({
    ...contrat,
    functionName: "hasRole",
    args: role.data ? [role.data, adresse] : undefined,
    query: { enabled: Boolean(role.data), refetchInterval: RAFRAICHIR_MS },
  });
  return { estArbitre: detient.data === true, isLoading: role.isLoading || detient.isLoading };
}

/** Pénalité d'annulation en points de base, lue sur le contrat (500 = 5 %). */
export function usePenaliteBps() {
  const lecture = useReadContract({ ...contrat, functionName: "PENALITE_BPS" });
  return lecture.data;
}
