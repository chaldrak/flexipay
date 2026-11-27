import { CarteCompte } from "../components/CarteCompte";
import { PlanCarte } from "../components/PlanCarte";
import { Alerte, Bouton, Carte } from "../components/ui";
import { useMesPlans } from "../hooks/usePlans";
import { fr } from "../i18n/fr";

export function Accueil({ adresse }: { adresse: `0x${string}` }) {
  const { mesPlans, isLoading, isError, tronque, refetch } = useMesPlans(adresse);

  return (
    <div className="space-y-6">
      <CarteCompte adresse={adresse} />

      <section aria-labelledby="titre-plans" className="space-y-3">
        <h2 id="titre-plans" className="px-1 text-lg font-bold">
          {fr.plans.titre}
        </h2>

        {isLoading && <p className="px-1 text-lavande">{fr.plans.chargement}</p>}

        {isError && (
          <Carte className="space-y-3">
            <Alerte type="erreur">{fr.plans.erreur}</Alerte>
            <Bouton variante="discret" className="min-h-10 px-4 text-sm" onClick={refetch}>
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
