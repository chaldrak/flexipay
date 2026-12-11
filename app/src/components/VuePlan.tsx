import { Link } from "react-router-dom";
import { useNom, useScore } from "../hooks/useSession";
import { fr } from "../i18n/fr";
import { formaterDate, formaterJeton, raccourcirAdresse } from "../lib/format";
import { enRetard, montantsEcheances, progression, type Plan, type Role } from "../lib/plans";
import { BarreProgression } from "./BarreProgression";
import { EtatBadge } from "./EtatBadge";
import { Alerte, Carte } from "./ui";

/** Lien de retour, avec une zone tactile d'au moins 44 px. */
export function Retour({ vers = "/", libelle = fr.plans.retour }: { vers?: string; libelle?: string }) {
  return (
    <Link
      to={vers}
      className="inline-flex min-h-11 items-center rounded-lg px-1 text-lavande hover:text-white"
    >
      {libelle}
    </Link>
  );
}

/** État du plan, progression des versements et prochaine échéance. */
export function ResumePlan({ plan, roles }: { plan: Plan; roles: Role[] }) {
  const pourcent = progression(plan);
  const montants = montantsEcheances(plan.montantTotal, plan.nbEcheances);
  const retard = enRetard(plan, BigInt(Math.floor(Date.now() / 1000)));
  const prochaine = plan.etat === "Actif" ? montants[plan.echeancesPayees] : undefined;

  return (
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
  );
}

/** Liste des échéances, payées ou à venir. */
export function EcheancesPlan({ plan }: { plan: Plan }) {
  const montants = montantsEcheances(plan.montantTotal, plan.nbEcheances);
  return (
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
  );
}

/** Client, marchand, date limite et empreinte du dossier. */
export function PartiesPlan({
  plan,
  roles,
  signalerLectureSeule = true,
}: {
  plan: Plan;
  roles: Role[];
  signalerLectureSeule?: boolean;
}) {
  const nomClient = useNom(plan.client);
  const nomMarchand = useNom(plan.marchand);
  const fiabilite = useScore(plan.client);
  return (
    <Carte>
      <h2 className="text-lg font-bold">{fr.plans.parties}</h2>
      <dl className="mt-3 space-y-3">
        <Info libelle={fr.plans.client} valeur={raccourcirAdresse(plan.client)} titre={plan.client} nom={nomClient} moi={roles.includes("client")} />
        <Info libelle={fr.plans.marchand} valeur={raccourcirAdresse(plan.marchand)} titre={plan.marchand} nom={nomMarchand} moi={roles.includes("marchand")} />
        <Info libelle={fr.plans.dateLimite} valeur={formaterDate(plan.dateLimite)} />
        <Info libelle={fr.plans.dossier} valeur={raccourcirAdresse(plan.hashDossier)} titre={plan.hashDossier} />
      </dl>
      {fiabilite && (
        <div className="mt-4 rounded-xl bg-surface-haute p-4">
          <p className="text-sm text-lavande">{fr.fiabilite.titre}</p>
          <p className="text-xl font-bold tabular-nums">
            {fiabilite.score === null ? fr.fiabilite.aucune : fr.fiabilite.note(fiabilite.score)}
          </p>
          {fiabilite.score !== null && (
            <p className="text-sm text-lavande">
              {fr.fiabilite.detail(fiabilite.reussis, fiabilite.annules, fiabilite.expires)}
            </p>
          )}
        </div>
      )}
      {(nomClient || nomMarchand) && <p className="mt-4 text-sm text-lavande">{fr.profil.nomNonVerifie}</p>}
      {signalerLectureSeule && roles.length === 0 && (
        <p className="mt-4 text-sm text-lavande">{fr.plans.nonPartie}</p>
      )}
    </Carte>
  );
}

function Info({
  libelle,
  valeur,
  titre,
  nom,
  moi = false,
}: {
  libelle: string;
  valeur: string;
  titre?: string;
  nom?: string | null;
  moi?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-lavande">{libelle}</dt>
      <dd className="text-right font-mono text-sm" title={titre}>
        {nom && <span className="block break-words font-sans text-base font-semibold">{nom}</span>}
        {valeur}
        {moi && <span className="ml-2 font-sans text-lavande">({fr.plans.vous})</span>}
      </dd>
    </div>
  );
}
