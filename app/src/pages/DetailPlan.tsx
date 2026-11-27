import { Link, useParams } from "react-router-dom";
import { BarreProgression } from "../components/BarreProgression";
import { ActionsPlan } from "../components/ActionsPlan";
import { EtatBadge } from "../components/EtatBadge";
import { PayerEcheance } from "../components/PayerEcheance";
import { TrancherLitige } from "../components/TrancherLitige";
import { Alerte, Bouton, Carte } from "../components/ui";
import { useEnPause, useEstArbitre } from "../hooks/useEtatContrat";
import { usePlan } from "../hooks/usePlans";
import { fr } from "../i18n/fr";
import { formaterDate, formaterJeton, raccourcirAdresse } from "../lib/format";
import { enRetard, montantsEcheances, progression, rolesDans } from "../lib/plans";

/** Identifiant d'URL valide : uniquement des chiffres, sinon `null`. */
function lireId(param: string | undefined): bigint | null {
  return param && /^\d{1,20}$/.test(param) ? BigInt(param) : null;
}

function Retour() {
  return (
    <Link to="/" className="inline-block rounded-lg px-1 py-2 text-lavande hover:text-white">
      {fr.plans.retour}
    </Link>
  );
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
          <Bouton variante="discret" className="min-h-10 px-4 text-sm" onClick={refetch}>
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
  const pourcent = progression(plan);
  const montants = montantsEcheances(plan.montantTotal, plan.nbEcheances);
  const retard = enRetard(plan, BigInt(Math.floor(Date.now() / 1000)));
  const prochaine = plan.etat === "Actif" ? montants[plan.echeancesPayees] : undefined;

  return (
    <div className="space-y-4">
      <Retour />

      <Carte className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              {fr.plans.plan} #{plan.id.toString()}
            </h1>
            {roles.length > 0 && (
              <p className="text-sm text-lavande">{roles.map((r) => fr.roles[r]).join(" · ")}</p>
            )}
          </div>
          <EtatBadge etat={plan.etat} />
        </div>

        <p className="text-lavande">{fr.etats[plan.etat].description}</p>

        <div className="space-y-2">
          <BarreProgression pourcentage={pourcent} libelle={`${fr.plans.montantVerse} : ${pourcent} %`} />
          <p className="tabular-nums">
            <strong className="text-xl">{formaterJeton(plan.montantVerse)}</strong>{" "}
            <span className="text-lavande">
              / {formaterJeton(plan.montantTotal)} STT ({pourcent} %)
            </span>
          </p>
        </div>

        {prochaine !== undefined && (
          <div className="rounded-xl bg-surface-haute p-4">
            <p className="text-sm text-lavande">{fr.plans.prochaine}</p>
            <p className="text-xl font-bold tabular-nums">{formaterJeton(prochaine)} STT</p>
          </div>
        )}

        {retard && <Alerte type="erreur">{fr.plans.enRetard}</Alerte>}
      </Carte>

      <PayerEcheance plan={plan} estClient={roles.includes("client")} />
      <ActionsPlan plan={plan} roles={roles} enPause={enPause} />
      {estArbitre && <TrancherLitige plan={plan} enPause={enPause} />}

      <Carte>
        <h2 className="text-lg font-bold">{fr.plans.echeances}</h2>
        <ol className="mt-3 divide-y divide-white/10">
          {montants.map((montant, i) => {
            const payee = i < plan.echeancesPayees;
            return (
              <li key={i} className="flex items-center justify-between gap-3 py-3">
                <span>
                  {fr.plans.echeanceNumero} {i + 1}/{plan.nbEcheances}
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums">{formaterJeton(montant)} STT</span>
                  <span
                    className={`w-20 text-right text-sm font-semibold ${payee ? "text-succes" : "text-lavande"}`}
                  >
                    {payee ? `✓ ${fr.plans.payee}` : fr.plans.aVenir}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </Carte>

      <Carte>
        <h2 className="text-lg font-bold">{fr.plans.parties}</h2>
        <dl className="mt-3 space-y-3">
          <Info libelle={fr.plans.client} valeur={raccourcirAdresse(plan.client)} titre={plan.client} moi={roles.includes("client")} />
          <Info libelle={fr.plans.marchand} valeur={raccourcirAdresse(plan.marchand)} titre={plan.marchand} moi={roles.includes("marchand")} />
          <Info libelle={fr.plans.dateLimite} valeur={formaterDate(plan.dateLimite)} />
          <Info libelle={fr.plans.dossier} valeur={raccourcirAdresse(plan.hashDossier)} titre={plan.hashDossier} />
        </dl>
        {roles.length === 0 && <p className="mt-4 text-sm text-lavande">{fr.plans.nonPartie}</p>}
      </Carte>
    </div>
  );
}

function Info({
  libelle,
  valeur,
  titre,
  moi = false,
}: {
  libelle: string;
  valeur: string;
  titre?: string;
  moi?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-lavande">{libelle}</dt>
      <dd className="font-mono text-sm" title={titre}>
        {valeur}
        {moi && <span className="ml-2 font-sans text-lavande">({fr.plans.vous})</span>}
      </dd>
    </div>
  );
}
