import { Link } from "react-router-dom";
import { CarteCompte } from "../components/CarteCompte";
import { PlanCarte } from "../components/PlanCarte";
import { Alerte, Bouton, Carte } from "../components/ui";
import { useEstArbitre } from "../hooks/useEtatContrat";
import { useMesPlans } from "../hooks/usePlans";
import { fr } from "../i18n/fr";

export function Accueil({ adresse }: { adresse: `0x${string}` }) {
  const { mesPlans, isLoading, isError, tronque, refetch } = useMesPlans(adresse);
  const { estArbitre } = useEstArbitre(adresse);

  return (
    <div className="space-y-6">
      <CarteCompte adresse={adresse} />

      <section aria-labelledby="titre-plans" className="space-y-3">
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 id="titre-plans" className="text-lg font-bold">
            {fr.plans.titre}
          </h2>
          {estArbitre && (
            <Link to="/arbitrage" className="ml-auto text-sm text-lavande underline hover:text-white">
              {fr.arbitrage.lien}
            </Link>
          )}
          <Link
            to="/nouveau"
            className="inline-flex min-h-11 items-center rounded-xl bg-orange px-4 text-sm font-semibold text-fond transition-colors hover:bg-orange-clair active:bg-orange-clair"
          >
            {fr.nouveauPlan.lien}
          </Link>
        </div>

        {isLoading && <p className="px-1 text-lavande">{fr.plans.chargement}</p>}

        {isError && (
          <Carte className="space-y-3">
            <Alerte type="erreur">{fr.plans.erreur}</Alerte>
            <Bouton variante="discret" className="min-h-11 px-4 text-sm" onClick={refetch}>
              {fr.plans.reessayer}
            </Bouton>
          </Carte>
        )}

        {!isLoading && !isError && mesPlans.length === 0 && (
          <Carte className="text-center">
            <p className="font-semibold">{fr.plans.vide}</p>
            <p className="mt-1 text-sm text-lavande">{fr.plans.videAide}</p>
          </Carte>
        )}

        <ul className="space-y-3">
          {mesPlans.map(({ plan, roles }) => (
            <li key={plan.id.toString()}>
              <PlanCarte plan={plan} roles={roles} />
            </li>
          ))}
        </ul>

        {tronque && <p className="px-1 text-sm text-lavande">{fr.plans.tronque}</p>}
      </section>
    </div>
  );
}
