import { Link } from "react-router-dom";
import { fr } from "../i18n/fr";
import { formaterJeton } from "../lib/format";
import { progression, type Plan, type Role } from "../lib/plans";
import { BarreProgression } from "./BarreProgression";
import { EtatBadge } from "./EtatBadge";

export function PlanCarte({ plan, roles }: { plan: Plan; roles: Role[] }) {
  const pourcent = progression(plan);

  return (
    <Link
      to={`/plans/${plan.id}`}
      className="block rounded-2xl bg-surface p-5 ring-1 ring-transparent transition-shadow hover:ring-lavande/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">
            {fr.plans.plan} #{plan.id.toString()}
          </p>
          {roles.length > 0 && <p className="text-sm text-lavande">{roles.map((r) => fr.roles[r]).join(" · ")}</p>}
        </div>
        <EtatBadge etat={plan.etat} />
      </div>

      <div className="mt-4 space-y-2">
        <BarreProgression pourcentage={pourcent} libelle={`${fr.plans.plan} ${plan.id} : ${pourcent} %`} />
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="tabular-nums">
            <strong className="text-base">{formaterJeton(plan.montantVerse)}</strong> /{" "}
            {formaterJeton(plan.montantTotal)} STT {fr.plans.versements}
          </span>
          <span className="text-lavande tabular-nums">
            {plan.echeancesPayees}/{plan.nbEcheances} {fr.plans.echeancesPayees}
          </span>
        </div>
      </div>
    </Link>
  );
}
