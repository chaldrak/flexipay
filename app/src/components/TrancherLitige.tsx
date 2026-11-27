import { useState } from "react";
import { useTransactions } from "../hooks/useTransactions";
import { fr } from "../i18n/fr";
import { formaterJeton } from "../lib/format";
import type { Plan } from "../lib/plans";
import { Confirmation } from "./Confirmation";
import { SuiviTransaction } from "./SuiviTransaction";
import { Alerte, Bouton, Carte } from "./ui";

/** Décision de l'arbitre sur un plan en litige. */
export function TrancherLitige({ plan, enPause }: { plan: Plan; enPause: boolean }) {
  const t = fr.arbitrage;
  const { etape, trancher } = useTransactions();
  const [choix, setChoix] = useState<"marchand" | "client" | null>(null);

  if (plan.etat !== "EnLitige") return null;
  const enCours = etape.phase === "signature" || etape.phase === "confirmation";
  const montant = `${formaterJeton(plan.montantVerse)} STT`;

  async function lancer() {
    if (!choix) return;
    await trancher(plan, choix === "marchand");
    setChoix(null);
  }

  return (
    <Carte className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{t.trancherTitre}</h2>
        <p className="text-sm text-lavande">{t.trancherAide}</p>
      </div>

      {enPause && <Alerte type="erreur">{fr.actions.pausee}</Alerte>}

      {choix === null && (
        <div className="grid grid-cols-1 gap-3">
          <Bouton variante="secondaire" disabled={enPause || enCours} onClick={() => setChoix("marchand")}>
            {t.enFaveurMarchand}
          </Bouton>
          <Bouton variante="secondaire" disabled={enPause || enCours} onClick={() => setChoix("client")}>
            {t.enFaveurClient}
          </Bouton>
        </div>
      )}

      {choix === "marchand" && (
        <Confirmation
          titre={t.confirmerMarchand}
          libelleConfirmer={t.confirmerMarchand}
          onConfirmer={() => void lancer()}
          onRetour={() => setChoix(null)}
          occupe={enCours}
        >
          <p>
            {t.marchandRecoit} <strong className="text-white tabular-nums">{montant}</strong>. {t.planTermine}
          </p>
        </Confirmation>
      )}

      {choix === "client" && (
        <Confirmation
          titre={t.confirmerClient}
          libelleConfirmer={t.confirmerClient}
          onConfirmer={() => void lancer()}
          onRetour={() => setChoix(null)}
          occupe={enCours}
        >
          <p>
            {t.clientRembourse} <strong className="text-white tabular-nums">{montant}</strong>, {t.sansPenalite}.{" "}
            {t.planAnnule}
          </p>
        </Confirmation>
      )}

      <SuiviTransaction etape={etape} />
    </Carte>
  );
}
