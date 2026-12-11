import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { zeroAddress } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { paiementEchelonneAbi, paiementEchelonneAddress } from "../contracts/PaiementEchelonne";
import { appelerApi, type PlansIndexes } from "../lib/api";
import { idsALire, lirePlan, rolesDans, trierRecentsDabord, type Plan, type PlanBrut, type Role } from "../lib/plans";
import { useSession } from "./useSession";

const contrat = { address: paiementEchelonneAddress, abi: paiementEchelonneAbi } as const;

/** Rafraîchissement automatique : de nouveaux versements peuvent arriver à tout moment. */
const RAFRAICHIR_MS = 15_000;

/** Au-delà, on ne lit que les plans les plus récents. */
export const MAX_PLANS_LUS = 500n;

export type PlanDeLUtilisateur = { plan: Plan; roles: Role[] };

type Index = { nbIndexes: bigint; ids: bigint[] };

/** Lit sur la blockchain les plans désignés par `index`, ou tous si `index` vaut `null`. */
function useLirePlans(index: Index | null, actif = true) {
  const nombre = useReadContract({
    ...contrat,
    functionName: "nbPlans",
    query: { refetchInterval: RAFRAICHIR_MS },
  });

  const total = nombre.data ?? 0n;
  const { ids, tronque } = useMemo(
    () => (actif ? idsALire(total, index, MAX_PLANS_LUS) : { ids: [], tronque: false }),
    [total, index, actif],
  );

  const lecture = useReadContracts({
    contracts: ids.map((id) => ({ ...contrat, functionName: "plans" as const, args: [id] as const })),
    query: { enabled: ids.length > 0, refetchInterval: RAFRAICHIR_MS },
  });

  const plans = useMemo<Plan[]>(() => {
    if (!lecture.data) return [];
    const liste: Plan[] = [];
    lecture.data.forEach((resultat, i) => {
      if (resultat.status !== "success" || ids[i] === undefined) return;
      liste.push(lirePlan(ids[i], resultat.result as unknown as PlanBrut));
    });
    return trierRecentsDabord(liste);
  }, [lecture.data, ids]);

  return {
    plans,
    tronque,
    isLoading: !actif || nombre.isLoading || (ids.length > 0 && lecture.isLoading),
    isError: nombre.isError || lecture.isError,
    refetch: () => {
      void nombre.refetch();
      void lecture.refetch();
    },
  };
}

/** Tous les plans du contrat (les plus récents d'abord), quel que soit leur propriétaire. */
export function useTousLesPlans() {
  return useLirePlans(null);
}

/**
 * Les plans où `adresse` est client ou marchand, du plus récent au plus ancien.
 * L'API, si l'on y est connecté, dit lesquels lire ; leur état vient toujours de la
 * blockchain. Sans elle, on lit tous les plans et on filtre.
 */
export function useMesPlans(adresse: `0x${string}`) {
  const { profil, chargement } = useSession(adresse);
  const reponse = useQuery({
    queryKey: ["plans-indexes", adresse],
    enabled: profil !== null,
    retry: false,
    refetchInterval: 60_000,
    queryFn: () => appelerApi<PlansIndexes>("GET", "/plans"),
  });

  const donnees = profil && !reponse.isError ? reponse.data : undefined;
  const index = useMemo<Index | null>(
    () =>
      donnees ? { nbIndexes: BigInt(donnees.nbPlansIndexes), ids: donnees.plans.map((p) => BigInt(p.id)) } : null,
    [donnees],
  );
  // On attend de savoir si l'API répond, pour ne pas lire tous les plans pour rien.
  const enAttente = chargement || (profil !== null && reponse.isLoading);

  const { plans, ...reste } = useLirePlans(index, !enAttente);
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
