import { useAccount, useDisconnect } from "wagmi";
import { CarteCompte } from "./components/CarteCompte";
import { ConnexionWallet } from "./components/ConnexionWallet";
import { Logo } from "./components/Logo";
import { MauvaisReseau } from "./components/MauvaisReseau";
import { Bouton, Carte } from "./components/ui";
import { fr } from "./i18n/fr";
import { CHAIN } from "./wagmi";

function Contenu() {
  const { address, chainId, isConnected, isReconnecting } = useAccount();

  // Évite de montrer « Connectez-vous » pendant la reconnexion automatique.
  if (isReconnecting) return null;

  if (!isConnected || !address) return <ConnexionWallet />;
  if (chainId !== CHAIN.id) return <MauvaisReseau />;

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <CarteCompte adresse={address} />
      <Carte>
        <h2 className="text-lg font-bold">{fr.prochainement.titre}</h2>
        <p className="mt-2 text-lavande">{fr.prochainement.description}</p>
      </Carte>
    </div>
  );
}

export default function App() {
  const { isConnected } = useAccount();
  const { disconnect } = useDisconnect();

  return (
    <div className="safe-top safe-bottom min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="text-lg font-bold leading-tight">{fr.app.nom}</p>
            <p className="hidden text-sm text-lavande sm:block">{fr.app.slogan}</p>
          </div>
        </div>
        {isConnected && (
          <Bouton variante="discret" className="min-h-10 px-4 text-sm" onClick={() => disconnect()}>
            {fr.connexion.deconnecter}
          </Bouton>
        )}
      </header>

      <main className="px-4 pb-10 pt-4">
        <Contenu />
      </main>
    </div>
  );
}
