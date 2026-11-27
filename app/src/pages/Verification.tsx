import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Champ } from "../components/Champ";
import { VerifierDossier } from "../components/VerifierDossier";
import { EcheancesPlan, PartiesPlan, Retour, ResumePlan } from "../components/VuePlan";
import { Alerte, Bouton, Carte } from "../components/ui";
import { paiementEchelonneAddress } from "../contracts/PaiementEchelonne";
import { usePlan } from "../hooks/usePlans";
import { fr } from "../i18n/fr";
import { CHAIN } from "../wagmi";
import { lireId } from "./DetailPlan";

/** Saisie du numéro de plan à vérifier. Accessible sans wallet. */
export function Verification() {
  const t = fr.verification;
  const navigate = useNavigate();
  const [numero, setNumero] = useState("");
  const [erreur, setErreur] = useState<string | undefined>();

  function soumettre(e: FormEvent) {
    e.preventDefault();
    const id = lireId(numero.trim());
    if (id === null) {
      setErreur(t.numeroInvalide);
      return;
    }
    navigate(`/verifier/${id}`);
  }

  return (
    <div className="space-y-4">
      <Retour vers="/" libelle="← FlexiPay" />
      <form onSubmit={soumettre} noValidate>
        <Carte className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold">{t.titre}</h1>
            <p className="mt-1 text-lavande">{t.intro}</p>
          </div>
          <Champ
            id="numero"
            libelle={t.numero}
            aide={t.numeroAide}
            erreur={erreur}
            value={numero}
            onChange={(e) => {
              setNumero(e.target.value);
              setErreur(undefined);
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
          />
          <Bouton type="submit" pleineLargeur>
            {t.chercher}
          </Bouton>
        </Carte>
      </form>
    </div>
  );
}

/** Vue publique en lecture seule d'un plan, avec vérification du dossier. */
export function VerificationPlan() {
  const t = fr.verification;
  const { id: param } = useParams();
  const id = lireId(param);
  const { plan, isLoading, isError, refetch } = usePlan(id);
  const [lienCopie, setLienCopie] = useState(false);

  async function copierLien() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/verifier/${param}`);
      setLienCopie(true);
      setTimeout(() => setLienCopie(false), 2000);
    } catch {
      // Presse-papiers indisponible : on ignore.
    }
  }

  const retour = <Retour vers="/verifier" libelle={`← ${t.titre}`} />;

  if (isLoading) {
    return (
      <div className="space-y-4">
        {retour}
        <p className="px-1 text-lavande">{fr.plans.chargement}</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4">
        {retour}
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
        {retour}
        <Carte className="text-center">
          <h1 className="text-xl font-bold">{fr.plans.introuvable}</h1>
          <p className="mt-2 text-lavande">{fr.plans.introuvableAide}</p>
        </Carte>
      </div>
    );
  }

  const explorateur = CHAIN.blockExplorers?.default.url;

  return (
    <div className="space-y-4">
      {retour}
      <p className="px-1 text-sm text-lavande">{t.lectureSeule}</p>
      <ResumePlan plan={plan} roles={[]} />
      <EcheancesPlan plan={plan} />
      <PartiesPlan plan={plan} roles={[]} signalerLectureSeule={false} />
      <VerifierDossier hashAttendu={plan.hashDossier} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <Bouton variante="discret" pleineLargeur onClick={() => void copierLien()}>
          {lienCopie ? t.lienCopie : t.copierLien}
        </Bouton>
        {explorateur && (
          <a
            href={`${explorateur}/address/${paiementEchelonneAddress}#readContract`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 text-base font-semibold text-lavande ring-1 ring-inset ring-lavande/40 hover:bg-surface-haute"
          >
            {t.voirContrat}
          </a>
        )}
      </div>
    </div>
  );
}
