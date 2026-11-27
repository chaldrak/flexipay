import { useState } from "react";
import { useBalance, useReadContract } from "wagmi";
import { stableTestAbi, stableTestAddress } from "../contracts/StableTest";
import { fr } from "../i18n/fr";
import { formaterEth, formaterJeton, raccourcirAdresse } from "../lib/format";
import { Alerte, Bouton, Carte } from "./ui";

function Ligne({
  libelle,
  aide,
  children,
}: {
  libelle: string;
  aide: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-white/10 py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{libelle}</p>
        <p className="text-sm text-lavande">{aide}</p>
      </div>
      <p className="shrink-0 text-right text-xl font-bold tabular-nums">{children}</p>
    </div>
  );
}

export function CarteCompte({ adresse }: { adresse: `0x${string}` }) {
  const [copie, setCopie] = useState(false);

  const jeton = useReadContract({
    address: stableTestAddress,
    abi: stableTestAbi,
    functionName: "balanceOf",
    args: [adresse],
  });
  const eth = useBalance({ address: adresse });

  async function copier() {
    try {
      await navigator.clipboard.writeText(adresse);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // Presse-papiers indisponible (contexte non sécurisé) : on ignore.
    }
  }

  const affichage = (valeur: string | undefined, enCours: boolean, unite: string) =>
    enCours ? fr.compte.chargement : valeur === undefined ? fr.compte.indisponible : `${valeur} ${unite}`;

  return (
    <Carte>
      <h2 className="text-lg font-bold">{fr.compte.titre}</h2>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-haute p-4">
        <div className="min-w-0">
          <p className="text-sm text-lavande">{fr.compte.adresse}</p>
          <p className="font-mono text-base" title={adresse}>
            {raccourcirAdresse(adresse)}
          </p>
        </div>
        <Bouton variante="discret" className="min-h-11 px-4 text-sm" onClick={copier}>
          {copie ? fr.compte.copie : fr.compte.copier}
        </Bouton>
      </div>

      <div className="mt-6">
        <Ligne libelle={fr.compte.soldeJeton} aide={fr.compte.soldeJetonAide}>
          {affichage(
            jeton.data === undefined ? undefined : formaterJeton(jeton.data),
            jeton.isLoading,
            "STT",
          )}
        </Ligne>
        <Ligne libelle={fr.compte.soldeEth} aide={fr.compte.soldeEthAide}>
          {affichage(
            eth.data === undefined ? undefined : formaterEth(eth.data.value),
            eth.isLoading,
            "ETH",
          )}
        </Ligne>
      </div>

      {eth.data?.value === 0n && (
        <div className="mt-4">
          <Alerte type="erreur">{fr.gaz.aucunEth}</Alerte>
        </div>
      )}
    </Carte>
  );
}
