import { useState } from "react";
import { useTransactions } from "../hooks/useTransactions";
import { usePenaliteBps } from "../hooks/useEtatContrat";
import { fr } from "../i18n/fr";
import { formaterJeton } from "../lib/format";
import { actionsPossibles, calculerAnnulation, type Plan, type Role } from "../lib/plans";
import { Confirmation } from "./Confirmation";
import { SuiviTransaction } from "./SuiviTransaction";
import { Alerte, Bouton, Carte } from "./ui";

type Choix = "confirmerLivraison" | "annuler" | "ouvrirLitige";

/** Actions du client et du marchand autres que le paiement : livraison, annulation, litige. */
export function ActionsPlan({ plan, roles, enPause }: { plan: Plan; roles: Role[]; enPause: boolean }) {
  const t = fr.actions;
  const { etape, confirmerLivraison, annuler, ouvrirLitige } = useTransactions();
  const bps = usePenaliteBps();
  const [choix, setChoix] = useState<Choix | null>(null);

  const possibles = actionsPossibles(plan, roles, false).filter(
    (a): a is Choix => a === "annuler" || a === "confirmerLivraison" || a === "ouvrirLitige",
  );
  if (possibles.length === 0) return null;

  const enCours = etape.phase === "signature" || etape.phase === "confirmation";

  async function lancer() {
    if (!choix) return;
    if (choix === "confirmerLivraison") await confirmerLivraison(plan);
    else if (choix === "annuler") await annuler(plan);
    else await ouvrirLitige(plan);
    setChoix(null);
  }

  const boutons: Record<Choix, string> = {
    confirmerLivraison: t.confirmerLivraison.bouton,
    annuler: t.annuler.bouton,
    ouvrirLitige: t.ouvrirLitige.bouton,
  };

  return (
    <Carte className="space-y-4">
      <h2 className="text-lg font-bold">{t.titre}</h2>

      {enPause && <Alerte type="erreur">{t.pausee}</Alerte>}

      {choix === null && (
        <div className="space-y-3">
          {possibles.map((a) => (
            <Bouton
              key={a}
              pleineLargeur
              variante={a === "confirmerLivraison" ? "principal" : "discret"}
              disabled={enPause || enCours}
              onClick={() => setChoix(a)}
            >
              {boutons[a]}
            </Bouton>
          ))}
        </div>
      )}

      {choix === "confirmerLivraison" && (
        <Confirmation
          titre={t.confirmerLivraison.question}
          libelleConfirmer={t.confirmerLivraison.bouton}
          onConfirmer={() => void lancer()}
          onRetour={() => setChoix(null)}
          occupe={enCours}
        >
          <p>{t.confirmerLivraison.recu}</p>
          <p>
            <strong className="text-white tabular-nums">{formaterJeton(plan.montantVerse)} STT</strong>{" "}
            {t.confirmerLivraison.versement}
          </p>
        </Confirmation>
      )}

      {choix === "annuler" && (
        <Confirmation
          titre={t.annuler.question}
          libelleConfirmer={t.annuler.confirmer}
          onConfirmer={() => void lancer()}
          onRetour={() => setChoix(null)}
          occupe={enCours}
          desactive={bps === undefined}
        >
          <p>{t.annuler.effet}</p>
          {bps === undefined ? (
            <p>{t.annuler.chargementPenalite}</p>
          ) : plan.montantVerse === 0n ? (
            <p>{t.annuler.rienVerse}</p>
          ) : (
            (() => {
              const { penalite, remboursement } = calculerAnnulation(plan.montantVerse, bps);
              return (
                <>
                  <p>
                    {t.annuler.vousRecuperez}{" "}
                    <strong className="text-white tabular-nums">{formaterJeton(remboursement)} STT</strong>.
                  </p>
                  <p>
                    {t.annuler.marchandRecoit}{" "}
                    <strong className="text-white tabular-nums">{formaterJeton(penalite)} STT</strong>{" "}
                    {t.annuler.penalite} ({Number(bps) / 100} %).
                  </p>
                </>
              );
            })()
          )}
        </Confirmation>
      )}

      {choix === "ouvrirLitige" && (
        <Confirmation
          titre={t.ouvrirLitige.question}
          libelleConfirmer={t.ouvrirLitige.confirmer}
          onConfirmer={() => void lancer()}
          onRetour={() => setChoix(null)}
          occupe={enCours}
          irreversible={false}
        >
          <p>{t.ouvrirLitige.effet}</p>
          <p>{t.ouvrirLitige.arbitre}</p>
        </Confirmation>
      )}

      <SuiviTransaction etape={etape} />
    </Carte>
  );
}
