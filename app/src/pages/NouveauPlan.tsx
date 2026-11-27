import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Champ, styleControle } from "../components/Champ";
import { SuiviTransaction } from "../components/SuiviTransaction";
import { Bouton, Carte } from "../components/ui";
import { useTransactions } from "../hooks/useTransactions";
import { fr } from "../i18n/fr";
import { serialiserDossier } from "../lib/dossier";
import { formaterJeton } from "../lib/format";
import {
  lireMontant,
  validerNouveauPlan,
  type ChampsNouveauPlan,
  type ErreursNouveauPlan,
  type ValeursNouveauPlan,
} from "../lib/formulaire";
import { montantsEcheances } from "../lib/plans";

/** `AAAA-MM-JJ` en heure locale, `jours` jours après aujourd'hui. */
function dateDans(jours: number): string {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  const deuxChiffres = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

const maintenant = () => BigInt(Math.floor(Date.now() / 1000));

export function NouveauPlan({ adresse }: { adresse: `0x${string}` }) {
  const t = fr.nouveauPlan;
  const { etape, creerPlan } = useTransactions();

  const [champs, setChamps] = useState<ChampsNouveauPlan>({
    marchand: "",
    montant: "",
    nbEcheances: "4",
    dateLimite: dateDans(30),
    description: "",
    reference: "",
  });
  const [erreurs, setErreurs] = useState<ErreursNouveauPlan>({});
  const [tentative, setTentative] = useState(false);
  const [cree, setCree] = useState<{ id: bigint; valeurs: ValeursNouveauPlan; champs: ChampsNouveauPlan } | null>(null);

  function modifier(champ: keyof ChampsNouveauPlan, valeur: string) {
    const suivants = { ...champs, [champ]: valeur };
    setChamps(suivants);
    // Après une première soumission, les erreurs se mettent à jour pendant la saisie.
    if (tentative) {
      const r = validerNouveauPlan(suivants, { adresse, maintenantSecondes: maintenant() });
      setErreurs(r.ok ? {} : r.erreurs);
    }
  }

  // Aperçu des échéances, dès que le montant et le nombre sont lisibles.
  const apercu = useMemo(() => {
    const total = lireMontant(champs.montant);
    const nb = /^\d+$/.test(champs.nbEcheances.trim()) ? Number(champs.nbEcheances) : 0;
    if (total === null || total === 0n || nb < 1 || nb > 255 || total < BigInt(nb)) return null;
    return montantsEcheances(total, nb);
  }, [champs.montant, champs.nbEcheances]);

  const enCours = etape.phase === "signature" || etape.phase === "confirmation";

  async function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    setTentative(true);
    const r = validerNouveauPlan(champs, { adresse, maintenantSecondes: maintenant() });
    if (!r.ok) {
      setErreurs(r.erreurs);
      return;
    }
    setErreurs({});
    const id = await creerPlan(r.valeurs);
    if (id !== null) setCree({ id, valeurs: r.valeurs, champs });
  }

  if (cree) {
    return (
      <div className="space-y-4">
        <Carte className="space-y-4">
          <h1 className="text-2xl font-bold">
            {fr.plans.plan} #{cree.id.toString()}
          </h1>
          <SuiviTransaction etape={etape} />
          <p className="text-lavande">{t.avertissementDossier}</p>
          <div className="space-y-2 rounded-xl bg-surface-haute p-4">
            <p className="text-sm text-lavande">{fr.plans.dossier}</p>
            <p className="break-all font-mono text-sm">{cree.valeurs.hashDossier}</p>
            <p className="pt-2 text-sm text-lavande">{t.description}</p>
            <p className="break-all font-mono text-sm">
              {serialiserDossier({ description: cree.champs.description, reference: cree.champs.reference })}
            </p>
          </div>
          <Link
            to={`/plans/${cree.id}`}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-orange px-5 font-semibold text-fond hover:bg-orange-clair"
          >
            {fr.plans.plan} #{cree.id.toString()}
          </Link>
        </Carte>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link to="/" className="inline-block rounded-lg px-1 py-2 text-lavande hover:text-white">
        {fr.plans.retour}
      </Link>

      <form onSubmit={soumettre} noValidate>
        <Carte className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold">{t.titre}</h1>
            <p className="mt-1 text-lavande">{t.intro}</p>
          </div>

          <Champ
            id="marchand"
            libelle={t.marchand}
            aide={t.marchandAide}
            erreur={erreurs.marchand}
            value={champs.marchand}
            onChange={(e) => modifier("marchand", e.target.value)}
            placeholder="0x…"
            autoComplete="off"
            spellCheck={false}
          />

          <div className="grid grid-cols-2 gap-4">
            <Champ
              id="montant"
              libelle={t.montant}
              erreur={erreurs.montant}
              value={champs.montant}
              onChange={(e) => modifier("montant", e.target.value)}
              inputMode="decimal"
              placeholder="1000"
              autoComplete="off"
            />
            <Champ
              id="nbEcheances"
              libelle={t.nbEcheances}
              erreur={erreurs.nbEcheances}
              value={champs.nbEcheances}
              onChange={(e) => modifier("nbEcheances", e.target.value)}
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <p className="-mt-3 text-sm text-lavande">{t.montantAide}</p>

          {apercu && (
            <div className="rounded-xl bg-surface-haute p-4">
              <p className="text-sm text-lavande">{t.apercu}</p>
              <p className="mt-1 font-semibold tabular-nums">
                {apercu.length > 1
                  ? `${apercu.length - 1} × ${formaterJeton(apercu[0])} STT`
                  : `1 × ${formaterJeton(apercu[0])} STT`}
              </p>
              {apercu.length > 1 && apercu[apercu.length - 1] !== apercu[0] && (
                <p className="text-sm text-lavande tabular-nums">
                  + {t.apercuLigne} {apercu.length} : {formaterJeton(apercu[apercu.length - 1])} STT ({t.apercuDerniere})
                </p>
              )}
            </div>
          )}

          <Champ
            id="dateLimite"
            libelle={t.dateLimite}
            aide={t.dateLimiteAide}
            erreur={erreurs.dateLimite}
            type="date"
            min={dateDans(1)}
            value={champs.dateLimite}
            onChange={(e) => modifier("dateLimite", e.target.value)}
          />

          <Champ
            id="description"
            libelle={t.description}
            aide={t.descriptionAide}
            erreur={erreurs.description}
            enfant={
              <textarea
                id="description"
                rows={3}
                value={champs.description}
                onChange={(e) => modifier("description", e.target.value)}
                aria-invalid={erreurs.description ? true : undefined}
                aria-describedby={`description-aide${erreurs.description ? " description-erreur" : ""}`}
                className={styleControle}
              />
            }
          />

          <Champ
            id="reference"
            libelle={t.reference}
            aide={t.referenceAide}
            erreur={erreurs.reference}
            value={champs.reference}
            onChange={(e) => modifier("reference", e.target.value)}
            autoComplete="off"
          />

          <p className="text-sm text-lavande">{t.avertissementDossier}</p>

          <Bouton type="submit" pleineLargeur disabled={enCours}>
            {enCours ? t.creation : t.creer}
          </Bouton>

          <SuiviTransaction etape={etape} />
        </Carte>
      </form>
    </div>
  );
}
