import { useSwitchChain } from "wagmi";
import { fr } from "../i18n/fr";
import { CHAIN } from "../wagmi";
import { Alerte, Bouton, Carte } from "./ui";

export function MauvaisReseau() {
  const { switchChain, isPending, error } = useSwitchChain();

  return (
    <Carte className="mx-auto max-w-md text-center">
      <h1 className="text-2xl font-bold">{fr.reseau.mauvais}</h1>
      <p className="mt-3 text-lavande">{fr.reseau.mauvaisDescription}</p>

      <div className="mt-6 space-y-4">
        <Bouton pleineLargeur disabled={isPending} onClick={() => switchChain({ chainId: CHAIN.id })}>
          {isPending ? fr.reseau.changementEnCours : fr.reseau.changer}
        </Bouton>
        {error && <Alerte type="erreur">{fr.reseau.changementRefuse}</Alerte>}
      </div>
    </Carte>
  );
}
