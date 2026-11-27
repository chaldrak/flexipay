import { Link } from "react-router-dom";
import { useConnect } from "wagmi";
import { fr } from "../i18n/fr";
import { Alerte, Bouton, Carte } from "./ui";

function messageErreur(erreur: Error): string {
  // MetaMask renvoie un refus utilisateur (code 4001) quand on ferme la fenêtre.
  if (erreur.name === "UserRejectedRequestError" || erreur.message.includes("rejected")) {
    return fr.connexion.refusee;
  }
  return fr.connexion.echec;
}

export function ConnexionWallet() {
  const { connect, connectors, isPending, error } = useConnect();
  const walletDetecte = typeof window !== "undefined" && "ethereum" in window;

  return (
    <Carte className="mx-auto max-w-md text-center">
      <h1 className="text-2xl font-bold">{fr.connexion.titre}</h1>
      <p className="mt-3 text-lavande">{fr.connexion.description}</p>

      <div className="mt-6 space-y-4">
        <Bouton
          pleineLargeur
          disabled={isPending || !walletDetecte}
          onClick={() => connect({ connector: connectors[0] })}
        >
          {isPending ? fr.connexion.enCours : fr.connexion.bouton}
        </Bouton>

        {!walletDetecte && <Alerte type="erreur">{fr.connexion.aucunWallet}</Alerte>}
        {error && <Alerte type="erreur">{messageErreur(error)}</Alerte>}
      </div>

      <Link
        to="/verifier"
        className="mt-6 inline-flex min-h-11 items-center rounded-lg px-2 text-lavande underline hover:text-white"
      >
        {fr.verification.sansConnexion}
      </Link>
    </Carte>
  );
}
