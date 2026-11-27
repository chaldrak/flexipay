import { fr } from "../i18n/fr";
import type { Etat } from "../lib/plans";

// Chaque état a un libellé : la couleur ne porte jamais seule l'information.
const styles: Record<Etat, string> = {
  Actif: "bg-orange-clair/20 text-orange-clair",
  Solde: "bg-lavande/20 text-lavande",
  EnLitige: "bg-erreur/20 text-erreur",
  Termine: "bg-succes/20 text-succes",
  Annule: "bg-white/15 text-white/80",
};

export function EtatBadge({ etat }: { etat: Etat }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-semibold ${styles[etat]}`}
    >
      {fr.etats[etat].libelle}
    </span>
  );
}
