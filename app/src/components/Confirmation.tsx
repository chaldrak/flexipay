import type { ReactNode } from "react";
import { fr } from "../i18n/fr";
import { Bouton } from "./ui";

/**
 * Confirmation avant une action qui déplace des fonds ou change définitivement l'état d'un plan :
 * l'utilisateur lit ce qui va se passer, avec les montants exacts, avant d'ouvrir MetaMask.
 */
export function Confirmation({
  titre,
  children,
  libelleConfirmer,
  onConfirmer,
  onRetour,
  occupe = false,
  desactive = false,
  irreversible = true,
}: {
  titre: string;
  children: ReactNode;
  libelleConfirmer: string;
  onConfirmer: () => void;
  onRetour: () => void;
  occupe?: boolean;
  desactive?: boolean;
  irreversible?: boolean;
}) {
  return (
    <div role="group" aria-label={titre} className="space-y-4 rounded-xl bg-surface-haute p-4 ring-1 ring-lavande/40">
      <h3 className="text-lg font-bold">{titre}</h3>
      <div className="space-y-2 text-lavande">{children}</div>
      {irreversible && <p className="font-semibold">{fr.actions.irreversible}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Bouton variante="discret" disabled={occupe} onClick={onRetour}>
          {fr.actions.retour}
        </Bouton>
        <Bouton disabled={occupe || desactive} onClick={onConfirmer}>
          {libelleConfirmer}
        </Bouton>
      </div>
    </div>
  );
}
