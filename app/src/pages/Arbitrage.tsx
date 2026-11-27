import { useState } from "react";
import { Link } from "react-router-dom";
import { Confirmation } from "../components/Confirmation";
import { PlanCarte } from "../components/PlanCarte";
import { SuiviTransaction } from "../components/SuiviTransaction";
import { Alerte, Bouton, Carte } from "../components/ui";
import { useEnPause, useEstArbitre } from "../hooks/useEtatContrat";
import { useTousLesPlans } from "../hooks/usePlans";
import { useTransactions } from "../hooks/useTransactions";
import { fr } from "../i18n/fr";

export function Arbitrage({ adresse }: { adresse: `0x${string}` }) {
  const t = fr.arbitrage;
  const { estArbitre, isLoading: roleEnLecture } = useEstArbitre(adresse);
  const { enPause } = useEnPause();
  const { plans, isLoading, isError, refetch } = useTousLesPlans();
  const { etape, mettreEnPause, reprendre } = useTransactions();
  const [confirmer, setConfirmer] = useState(false);

  const retour = (
    <Link to="/" className="inline-block rounded-lg px-1 py-2 text-lavande hover:text-white">
      {fr.plans.retour}
    </Link>
  );

  if (roleEnLecture) {
    return (
      <div className="space-y-4">
        {retour}
        <p className="px-1 text-lavande">{fr.plans.chargement}</p>
      </div>
    );
  }

  if (!estArbitre) {
    return (
      <div className="space-y-4">
        {retour}
        <Carte className="text-center">
          <h1 className="text-xl font-bold">{t.titre}</h1>
          <p className="mt-2 text-lavande">{t.reserve}</p>
        </Carte>
      </div>
    );
  }

  const litiges = plans.filter((p) => p.etat === "EnLitige");
  const enCours = etape.phase === "signature" || etape.phase === "confirmation";
  const p = fr.pause;

  async function basculer() {
    if (enPause) await reprendre();
    else await mettreEnPause();
    setConfirmer(false);
  }

  return (
    <div className="space-y-6">
      {retour}

      <Carte className="space-y-4">
        <h1 className="text-2xl font-bold">{t.titre}</h1>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-haute p-4">
          <div>
            <p className="text-sm text-lavande">{p.titre}</p>
            <p className="text-lg font-bold">{enPause ? p.enPause : p.enService}</p>
          </div>
          {!confirmer && (
            <Bouton
              variante={enPause ? "principal" : "discret"}
              className="min-h-11 px-4 text-sm"
              disabled={enCours}
              onClick={() => setConfirmer(true)}
            >
              {enPause ? p.reprendre : p.mettreEnPause}
            </Bouton>
          )}
        </div>

        {confirmer && (
          <Confirmation
            titre={enPause ? p.questionReprise : p.questionPause}
            libelleConfirmer={enPause ? p.reprendre : p.mettreEnPause}
            onConfirmer={() => void basculer()}
            onRetour={() => setConfirmer(false)}
            occupe={enCours}
            irreversible={false}
          >
            <p>{enPause ? p.effetReprise : p.effetPause}</p>
          </Confirmation>
        )}

        <SuiviTransaction etape={etape} />
      </Carte>

      <section aria-labelledby="titre-litiges" className="space-y-3">
        <h2 id="titre-litiges" className="px-1 text-lg font-bold">
          {t.litiges}
        </h2>

        {isLoading && <p className="px-1 text-lavande">{fr.plans.chargement}</p>}

        {isError && (
          <Carte className="space-y-3">
            <Alerte type="erreur">{fr.plans.erreur}</Alerte>
            <Bouton variante="discret" className="min-h-11 px-4 text-sm" onClick={refetch}>
              {fr.plans.reessayer}
            </Bouton>
          </Carte>
        )}

        {!isLoading && !isError && litiges.length === 0 && (
          <Carte className="text-center">
            <p className="text-lavande">{t.aucunLitige}</p>
          </Carte>
        )}

        <ul className="space-y-3">
          {litiges.map((plan) => (
            <li key={plan.id.toString()}>
              <PlanCarte plan={plan} roles={[]} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
