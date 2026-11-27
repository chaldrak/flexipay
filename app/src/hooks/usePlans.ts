import { useMemo } from "react";
import { zeroAddress } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { paiementEchelonneAbi, paiementEchelonneAddress } from "../contracts/PaiementEchelonne";
import { lirePlan, rolesDans, trierRecentsDabord, type Plan, type PlanBrut, type Role } from "../lib/plans";

const contrat = { address: paiementEchelonneAddress, abi: paiementEchelonneAbi } as const;

/** Rafraîchissement automatique : de nouveaux versements peuvent arriver à tout moment. */
const RAFRAICHIR_MS = 15_000;

/**
 * Au-delà, on ne lit que les plans les plus récents.
 * Cette lecture directe est une solution de départ : l'indexeur du backend (jalon 3.2)
 * la remplacera, car son coût grandit avec le nombre total de plans.
 */
export const MAX_PLANS_LUS = 500n;

export type PlanDeLUtilisateur = { plan: Plan; roles: Role[] };

/** Tous les plans du contrat (les plus récents d'abord), quel que soit leur propriétaire. */
export function useTousLesPlans() {
  const nombre = useReadContract({
    ...contrat,
    functionName: "nbPlans",
    query: { refetchInterval: RAFRAICHIR_MS },
  });

  const total = nombre.data ?? 0n;
  const premier = total > MAX_PLANS_LUS ? total - MAX_PLANS_LUS : 0n;
  const ids = useMemo(() => {
    const liste: bigint[] = [];
    for (let i = premier; i < total; i++) liste.push(i);
    return liste;
  }, [premier, total]);

  const lecture = useReadContracts({
    contracts: ids.map((id) => ({ ...contrat, functionName: "plans" as const, args: [id] as const })),
    query: { enabled: ids.length > 0, refetchInterval: RAFRAICHIR_MS },
  });

  const plans = useMemo<Plan[]>(() => {
    if (!lecture.data) return [];
    const liste: Plan[] = [];
    lecture.data.forEach((resultat, i) => {
      if (resultat.status !== "success") return;
      liste.push(lirePlan(ids[i], resultat.result as unknown as PlanBrut));
    });
    return trierRecentsDabord(liste);
  }, [lecture.data, ids]);

  return {
    plans,
    tronque: premier > 0n,
    isLoading: nombre.isLoading || (ids.length > 0 && lecture.isLoading),
    isError: nombre.isError || lecture.isError,
    refetch: () => {
      void nombre.refetch();
      void lecture.refetch();
    },
  };
}

/** Les plans où `adresse` est client ou marchand, du plus récent au plus ancien. */
export function useMesPlans(adresse: `0x${string}`) {
  const { plans, ...reste } = useTousLesPlans();
  const mesPlans = useMemo<PlanDeLUtilisateur[]>(
    () =>
      plans
        .map((plan) => ({ plan, roles: rolesDans(plan, adresse) }))
        .filter((p) => p.roles.length > 0),
    [plans, adresse],
  );
  return { mesPlans, ...reste };
}

/** Un plan par son identifiant. `plan` vaut `null` si l'identifiant n'existe pas. */
export function usePlan(id: bigint | null) {
  const lecture = useReadContract({
    ...contrat,
    functionName: "plans",
    args: id === null ? undefined : [id],
    query: { enabled: id !== null, refetchInterval: RAFRAICHIR_MS },
  });

  let plan: Plan | null = null;
  if (id !== null && lecture.data) {
    const brut = lecture.data as unknown as PlanBrut;
    // Le getter d'un mapping ne revert pas pour un identifiant inconnu : il renvoie des zéros.
    if (brut[0] !== zeroAddress) plan = lirePlan(id, brut);
  }

  return {
    plan,
    isLoading: id !== null && lecture.isLoading,
    isError: lecture.isError,
    refetch: () => void lecture.refetch(),
  };
}
