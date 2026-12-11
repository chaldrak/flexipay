import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createSiweMessage } from "viem/siwe";
import { useSignMessage } from "wagmi";
import { appelerApi, ErreurApi, type Profil, type SaisieProfil, type Score } from "../lib/api";
import { fr } from "../i18n/fr";
import { CHAIN } from "../wagmi";

const CLE = ["session"];

/**
 * Session auprès de l'API, pour le wallet `adresse`. Elle ne sert qu'au profil :
 * les paiements fonctionnent sans elle.
 */
export function useSession(adresse: `0x${string}`) {
  const client = useQueryClient();
  const { mutateAsync: signer } = useSignMessage();

  const session = useQuery({
    queryKey: CLE,
    retry: false,
    queryFn: async () => {
      try {
        return await appelerApi<Profil>("GET", "/me");
      } catch (erreur) {
        if (erreur instanceof ErreurApi && erreur.statut === 401) return null;
        throw erreur;
      }
    },
  });

  const connexion = useMutation({
    mutationFn: async () => {
      const { nonce } = await appelerApi<{ nonce: string }>("POST", "/auth/nonce");
      const message = createSiweMessage({
        address: adresse,
        chainId: CHAIN.id,
        domain: window.location.host,
        uri: window.location.origin,
        version: "1",
        nonce,
        statement: fr.profil.messageSignature,
      });
      const signature = await signer({ message });
      return appelerApi<Profil>("POST", "/auth/verify", { message, signature });
    },
    onSuccess: (profil) => client.setQueryData(CLE, profil),
  });

  const enregistrement = useMutation({
    mutationFn: (saisie: SaisieProfil) => appelerApi<Profil>("PUT", "/me", saisie),
    onSuccess: (profil) => {
      client.setQueryData(CLE, profil);
      void client.invalidateQueries({ queryKey: ["nom", profil.adresse] });
    },
  });

  // Une session ouverte avec un autre compte MetaMask ne compte pas.
  const profil = session.data?.adresse === adresse.toLowerCase() ? session.data : null;

  return { profil, chargement: session.isLoading, indisponible: session.isError, connexion, enregistrement };
}

/** Ferme la session de l'API. Sans effet si l'API ne répond pas. */
export function useFermerSession() {
  const client = useQueryClient();
  return async () => {
    await appelerApi("POST", "/auth/logout").catch(() => {});
    client.setQueryData(CLE, null);
  };
}

/** Nom public choisi par le titulaire d'une adresse, ou `null`. */
export function useNom(adresse: string) {
  const cle = adresse.toLowerCase();
  const { data } = useQuery({
    queryKey: ["nom", cle],
    retry: false,
    staleTime: 60_000,
    queryFn: () => appelerApi<{ nomAffichage: string | null }>("GET", `/profils/${cle}`),
  });
  return data?.nomAffichage ?? null;
}

/** Score de fiabilité d'une adresse, ou `null` si l'API ne répond pas. */
export function useScore(adresse: string) {
  const cle = adresse.toLowerCase();
  const { data } = useQuery({
    queryKey: ["score", cle],
    retry: false,
    staleTime: 60_000,
    queryFn: () => appelerApi<Score>("GET", `/score/${cle}`),
  });
  return data ?? null;
}
