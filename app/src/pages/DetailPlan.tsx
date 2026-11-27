import { useParams } from "react-router-dom";
import { ActionsPlan } from "../components/ActionsPlan";
import { PayerEcheance } from "../components/PayerEcheance";
import { TrancherLitige } from "../components/TrancherLitige";
import { Alerte, Bouton, Carte } from "../components/ui";
import { EcheancesPlan, PartiesPlan, Retour, ResumePlan } from "../components/VuePlan";
import { useEnPause, useEstArbitre } from "../hooks/useEtatContrat";
import { usePlan } from "../hooks/usePlans";
import { fr } from "../i18n/fr";
import { rolesDans } from "../lib/plans";

/** Identifiant d'URL valide : uniquement des chiffres, sinon `null`. */
export function lireId(param: string | undefined): bigint | null {
  return param && /^\d{1,20}$/.test(param) ? BigInt(param) : null;
}

export function DetailPlan({ adresse }: { adresse: `0x${string}` }) {
  const { id: param } = useParams();
  const id = lireId(param);
  const { plan, isLoading, isError, refetch } = usePlan(id);
  const { estArbitre } = useEstArbitre(adresse);
  const { enPause } = useEnPause();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Retour />
        <p className="px-1 text-lavande">{fr.plans.chargement}</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4">
        <Retour />
        <Carte className="space-y-3">
          <Alerte type="erreur">{fr.plans.erreur}</Alerte>
          <Bouton variante="discret" className="min-h-11 px-4 text-sm" onClick={refetch}>
            {fr.plans.reessayer}
          </Bouton>
        </Carte>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <Retour />
        <Carte className="text-center">
          <h1 className="text-xl font-bold">{fr.plans.introuvable}</h1>
          <p className="mt-2 text-lavande">{fr.plans.introuvableAide}</p>
        </Carte>
      </div>
    );
  }

  const roles = rolesDans(plan, adresse);

  return (
    <div className="space-y-4">
      <Retour />
      <ResumePlan plan={plan} roles={roles} />
      <PayerEcheance plan={plan} estClient={roles.includes("client")} />
      <ActionsPlan plan={plan} roles={roles} enPause={enPause} />
      {estArbitre && <TrancherLitige plan={plan} enPause={enPause} />}
      <EcheancesPlan plan={plan} />
      <PartiesPlan plan={plan} roles={roles} />
    </div>
  );
}
