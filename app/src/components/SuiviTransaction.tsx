import type { Etape } from "../hooks/useTransactions";
import { fr } from "../i18n/fr";
import { CHAIN } from "../wagmi";
import { Alerte } from "./ui";

/** Affiche où en est la transaction : signature, confirmation, succès ou erreur. */
export function SuiviTransaction({ etape }: { etape: Etape }) {
  if (etape.phase === "inactif") return null;

  if (etape.phase === "erreur") return <Alerte type="erreur">{etape.message}</Alerte>;
  if (etape.phase === "succes") return <Alerte type="succes">{etape.message}</Alerte>;

  const explorateur = CHAIN.blockExplorers?.default.url;

  return (
    <div role="status" aria-live="polite" className="space-y-1 rounded-xl bg-surface-haute p-4">
      <p className="font-semibold">{etape.libelle}</p>
      <p className="flex items-center gap-2 text-sm text-lavande">
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-lavande border-t-transparent"
        />
        {etape.phase === "signature" ? fr.transaction.signature : fr.transaction.confirmation}
      </p>
      {etape.phase === "confirmation" && explorateur && (
        <a
          href={`${explorateur}/tx/${etape.hash}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-orange-clair underline"
        >
          {fr.transaction.voirExplorateur}
        </a>
      )}
    </div>
  );
}
