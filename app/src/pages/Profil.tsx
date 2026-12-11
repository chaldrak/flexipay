import { useState, type FormEvent } from "react";
import { Champ } from "../components/Champ";
import { Alerte, Bouton, Carte } from "../components/ui";
import { Retour } from "../components/VuePlan";
import { useFermerSession, useSession } from "../hooks/useSession";
import { fr } from "../i18n/fr";
import { ErreurApi, type Profil as DonneesProfil } from "../lib/api";
import { raccourcirAdresse } from "../lib/format";

const t = fr.profil;

export function Profil({ adresse }: { adresse: `0x${string}` }) {
  const { profil, chargement, indisponible, connexion, enregistrement } = useSession(adresse);

  return (
    <div className="space-y-4">
      <Retour />
      <Carte className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">{t.titre}</h1>
          <p className="mt-1 font-mono text-sm text-lavande" title={adresse}>
            {raccourcirAdresse(adresse)}
          </p>
        </div>

        {chargement ? (
          <p className="text-lavande">{fr.compte.chargement}</p>
        ) : indisponible ? (
          <Alerte type="erreur">{t.indisponible}</Alerte>
        ) : profil ? (
          // La clé réinitialise le formulaire quand on change de compte.
          <Formulaire key={profil.adresse} profil={profil} enregistrement={enregistrement} />
        ) : (
          <>
            <p className="text-lavande">{t.explication}</p>
            <Bouton pleineLargeur disabled={connexion.isPending} onClick={() => connexion.mutate()}>
              {connexion.isPending ? t.signature : t.seConnecter}
            </Bouton>
            {connexion.isError && <Alerte type="erreur">{messageConnexion(connexion.error)}</Alerte>}
          </>
        )}
      </Carte>
    </div>
  );
}

/** Dit à quelle étape la connexion a échoué : wallet ou serveur. */
function messageConnexion(erreur: Error): string {
  if (erreur instanceof ErreurApi) {
    return erreur.statut === 401 ? t.serveurRefuse(window.location.origin) : t.serveurErreur(erreur.statut);
  }
  if (erreur.name === "UserRejectedRequestError") return t.signatureRefusee;
  const detail = "shortMessage" in erreur ? String(erreur.shortMessage) : erreur.message;
  return detail ? t.walletErreur(detail) : t.echecConnexion;
}

function Formulaire({
  profil,
  enregistrement,
}: {
  profil: DonneesProfil;
  enregistrement: ReturnType<typeof useSession>["enregistrement"];
}) {
  const fermer = useFermerSession();
  const [nom, setNom] = useState(profil.nomAffichage ?? "");
  const [email, setEmail] = useState(profil.email ?? "");
  const [mail, setMail] = useState(profil.notificationMail);
  const [push, setPush] = useState(profil.notificationPush);
  const refuses = enregistrement.error instanceof ErreurApi ? enregistrement.error.champs : [];

  function soumettre(evenement: FormEvent) {
    evenement.preventDefault();
    enregistrement.mutate({ nomAffichage: nom, email, notificationMail: mail, notificationPush: push });
  }

  return (
    <form onSubmit={soumettre} noValidate className="space-y-5">
      <Champ
        id="nom"
        libelle={t.nom}
        aide={t.nomAide}
        erreur={refuses.includes("nomAffichage") ? t.nomInvalide : undefined}
        value={nom}
        onChange={(e) => setNom(e.target.value)}
        autoComplete="name"
      />
      <Champ
        id="email"
        type="email"
        libelle={t.email}
        aide={t.emailAide}
        erreur={refuses.includes("email") ? t.emailInvalide : undefined}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
      />
      {profil.email &&
        (profil.emailVerifie ? (
          <Alerte type="succes">{t.emailConfirme}</Alerte>
        ) : (
          <p role="status" className="text-sm text-orange-clair">
            {t.emailAConfirmer}
          </p>
        ))}
      <fieldset>
        <legend className="font-semibold">{t.notifications}</legend>
        <p className="mt-1 text-sm text-lavande">{t.notificationsAide}</p>
        <Case libelle={t.parMail} coche={mail} changer={setMail} />
        <Case libelle={t.parPush} coche={push} changer={setPush} />
      </fieldset>

      <Bouton type="submit" pleineLargeur disabled={enregistrement.isPending}>
        {t.enregistrer}
      </Bouton>
      {enregistrement.isSuccess && <Alerte type="succes">{t.enregistre}</Alerte>}
      {enregistrement.isError && refuses.length === 0 && <Alerte type="erreur">{t.echecEnregistrement}</Alerte>}

      <Bouton type="button" variante="discret" pleineLargeur onClick={() => void fermer()}>
        {t.fermerSession}
      </Bouton>
    </form>
  );
}

function Case({ libelle, coche, changer }: { libelle: string; coche: boolean; changer: (v: boolean) => void }) {
  return (
    <label className="mt-2 flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 accent-orange" checked={coche} onChange={(e) => changer(e.target.checked)} />
      {libelle}
    </label>
  );
}
