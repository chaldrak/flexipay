import { useEnPause } from "../hooks/useEtatContrat";
import { fr } from "../i18n/fr";
import { Alerte } from "./ui";

/** Bandeau affiché sur toutes les pages quand l'arbitre a mis le contrat en pause. */
export function BannierePause() {
  const { enPause } = useEnPause();
  if (!enPause) return null;
  return (
    <div className="mb-4 rounded-2xl bg-surface p-4 ring-1 ring-erreur/50">
      <Alerte type="erreur">{fr.actions.pausee}</Alerte>
    </div>
  );
}
