import { useState } from "react";
import { fr } from "../i18n/fr";
import { correspond } from "../lib/dossier";
import { Champ, styleControle } from "./Champ";
import { Alerte, Carte } from "./ui";

/**
 * Prouve qu'un texte est bien le dossier d'un plan, sans wallet : l'empreinte est recalculée
 * dans le navigateur puis comparée à celle enregistrée sur la blockchain.
 */
export function VerifierDossier({ hashAttendu }: { hashAttendu: string }) {
  const t = fr.verification;
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");

  const saisi = description.trim() !== "";
  const ok = saisi && correspond({ description, reference }, hashAttendu);

  return (
    <Carte className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{t.dossierTitre}</h2>
        <p className="mt-1 text-sm text-lavande">{t.dossierAide}</p>
      </div>

      <Champ
        id="verif-description"
        libelle={fr.nouveauPlan.description}
        enfant={
          <textarea
            id="verif-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={styleControle}
          />
        }
      />
      <Champ
        id="verif-reference"
        libelle={fr.nouveauPlan.reference}
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        autoComplete="off"
      />

      {/* Résultat annoncé aux lecteurs d'écran dès qu'il change. */}
      <div aria-live="polite">
        {saisi && (ok ? <Alerte type="succes">{t.dossierCorrespond}</Alerte> : <Alerte type="erreur">{t.dossierDiffere}</Alerte>)}
      </div>
    </Carte>
  );
}
