import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAccount, useDisconnect } from "wagmi";
import { BannierePause } from "./components/BannierePause";
import { ConnexionWallet } from "./components/ConnexionWallet";
import { Logo } from "./components/Logo";
import { MauvaisReseau } from "./components/MauvaisReseau";
import { Bouton } from "./components/ui";
import { useFermerSession } from "./hooks/useSession";
import { fr } from "./i18n/fr";
import { Accueil } from "./pages/Accueil";
import { Arbitrage } from "./pages/Arbitrage";
import { DetailPlan } from "./pages/DetailPlan";
import { NouveauPlan } from "./pages/NouveauPlan";
import { Profil } from "./pages/Profil";
import { Verification, VerificationPlan } from "./pages/Verification";
import { CHAIN } from "./wagmi";

function Contenu() {
  const { address, chainId, isConnected, isReconnecting } = useAccount();

  // Évite de montrer « Connectez-vous » pendant la reconnexion automatique.
  if (isReconnecting) return null;

  if (!isConnected || !address) return <ConnexionWallet />;
  if (chainId !== CHAIN.id) return <MauvaisReseau />;

  return (
    <Routes>
      <Route path="/" element={<Accueil adresse={address} />} />
      <Route path="/plans/:id" element={<DetailPlan adresse={address} />} />
      <Route path="/nouveau" element={<NouveauPlan adresse={address} />} />
      <Route path="/arbitrage" element={<Arbitrage adresse={address} />} />
      <Route path="/profil" element={<Profil adresse={address} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const { isConnected } = useAccount();
  const { disconnect } = useDisconnect();
  const fermerSession = useFermerSession();

  return (
    <div className="safe-top safe-bottom min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link to="/" className="flex items-center gap-3 rounded-lg">
          <Logo />
          <div>
            <p className="text-lg font-bold leading-tight">{fr.app.nom}</p>
            <p className="hidden text-sm text-lavande sm:block">{fr.app.slogan}</p>
          </div>
        </Link>
        <nav className="flex items-center gap-3" aria-label="Navigation principale">
          <Link
            to="/verifier"
            className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-lavande underline hover:text-white"
          >
            {fr.verification.lien}
          </Link>
          {isConnected && (
            <Link
              to="/profil"
              className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-lavande underline hover:text-white"
            >
              {fr.profil.lien}
            </Link>
          )}
          {isConnected && (
            <Bouton
              variante="discret"
              className="min-h-11 px-4 text-sm"
              onClick={() => {
                void fermerSession();
                disconnect();
              }}
            >
              {fr.connexion.deconnecter}
            </Bouton>
          )}
        </nav>
      </header>

      <main className="px-4 pb-10 pt-4">
        <div className="mx-auto w-full max-w-md">
          <BannierePause />
          <Routes>
            {/* Pages publiques : lisibles sans wallet. */}
            <Route path="/verifier" element={<Verification />} />
            <Route path="/verifier/:id" element={<VerificationPlan />} />
            {/* Tout le reste demande un wallet connecté sur Sepolia. */}
            <Route path="/*" element={<Contenu />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
