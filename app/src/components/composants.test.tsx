// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashDossier } from "../lib/dossier";
import type { Etape } from "../hooks/useTransactions";
import { BarreProgression } from "./BarreProgression";
import { Champ } from "./Champ";
import { Confirmation } from "./Confirmation";
import { EtatBadge } from "./EtatBadge";
import { SuiviTransaction } from "./SuiviTransaction";
import { VerifierDossier } from "./VerifierDossier";

// Pas de globals Vitest : le nettoyage du DOM entre deux tests est à faire à la main.
afterEach(cleanup);

describe("EtatBadge", () => {
  it("affiche un libellé en français pour chaque état (jamais la couleur seule)", () => {
    const attendus = {
      Actif: "En cours",
      Solde: "Soldé",
      EnLitige: "En litige",
      Termine: "Terminé",
      Annule: "Annulé",
    } as const;
    for (const [etat, libelle] of Object.entries(attendus)) {
      const { unmount } = render(<EtatBadge etat={etat as keyof typeof attendus} />);
      expect(screen.getByText(libelle)).toBeTruthy();
      unmount();
    }
  });
});

describe("BarreProgression", () => {
  it("expose la progression aux technologies d'assistance", () => {
    render(<BarreProgression pourcentage={40} libelle="Plan 1 : 40 %" />);
    const barre = screen.getByRole("progressbar", { name: "Plan 1 : 40 %" });
    expect(barre.getAttribute("aria-valuenow")).toBe("40");
    expect(barre.getAttribute("aria-valuemin")).toBe("0");
    expect(barre.getAttribute("aria-valuemax")).toBe("100");
  });

  it("borne la valeur entre 0 et 100", () => {
    const { unmount } = render(<BarreProgression pourcentage={250} libelle="trop" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    unmount();
    render(<BarreProgression pourcentage={-10} libelle="négatif" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
  });
});

describe("Champ", () => {
  it("relie l'étiquette au champ", () => {
    render(<Champ id="montant" libelle="Montant total" />);
    expect(screen.getByLabelText("Montant total")).toBeTruthy();
  });

  it("signale l'erreur au champ et aux lecteurs d'écran", () => {
    render(<Champ id="montant" libelle="Montant" aide="Jusqu'à 6 décimales." erreur="Montant invalide" />);
    const champ = screen.getByLabelText("Montant");
    expect(champ.getAttribute("aria-invalid")).toBe("true");

    const alerte = screen.getByRole("alert");
    expect(alerte.textContent).toContain("Montant invalide");
    // Le champ est décrit par son aide ET son erreur
    const decrit = champ.getAttribute("aria-describedby") ?? "";
    expect(decrit).toContain("montant-aide");
    expect(decrit).toContain(alerte.id);
  });

  it("n'annonce aucune erreur quand tout va bien", () => {
    render(<Champ id="x" libelle="X" />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("X").getAttribute("aria-invalid")).toBeNull();
  });

  it("garde son style même si l'appelant passe une autre classe", () => {
    render(<Champ id="x" libelle="X" className="" />);
    expect(screen.getByLabelText("X").className).toContain("rounded-xl");
  });
});

describe("Confirmation", () => {
  function monter(props: Partial<React.ComponentProps<typeof Confirmation>> = {}) {
    const onConfirmer = vi.fn();
    const onRetour = vi.fn();
    render(
      <Confirmation
        titre="Annuler ce plan ?"
        libelleConfirmer="Annuler le plan"
        onConfirmer={onConfirmer}
        onRetour={onRetour}
        {...props}
      >
        <p>Vous récupérez 475 STT.</p>
      </Confirmation>,
    );
    return { onConfirmer, onRetour };
  }

  it("affiche le détail, l'avertissement d'irréversibilité et les deux choix", () => {
    monter();
    expect(screen.getByText("Vous récupérez 475 STT.")).toBeTruthy();
    expect(screen.getByText("Cette action est irréversible.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retour" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Annuler le plan" })).toBeTruthy();
  });

  it("n'envoie rien tant que l'utilisateur n'a pas confirmé", async () => {
    const { onConfirmer, onRetour } = monter();
    await userEvent.click(screen.getByRole("button", { name: "Retour" }));
    expect(onRetour).toHaveBeenCalledTimes(1);
    expect(onConfirmer).not.toHaveBeenCalled();
  });

  it("confirme une seule fois par clic", async () => {
    const { onConfirmer } = monter();
    await userEvent.click(screen.getByRole("button", { name: "Annuler le plan" }));
    expect(onConfirmer).toHaveBeenCalledTimes(1);
  });

  it("désactive les deux boutons pendant une transaction", async () => {
    const { onConfirmer } = monter({ occupe: true });
    const confirmer = screen.getByRole("button", { name: "Annuler le plan" }) as HTMLButtonElement;
    expect(confirmer.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Retour" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(confirmer);
    expect(onConfirmer).not.toHaveBeenCalled();
  });

  it("peut désactiver seulement la confirmation (donnée pas encore chargée)", () => {
    monter({ desactive: true });
    expect((screen.getByRole("button", { name: "Annuler le plan" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Retour" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("n'affiche pas « irréversible » pour une action réversible", () => {
    monter({ irreversible: false });
    expect(screen.queryByText("Cette action est irréversible.")).toBeNull();
  });
});

describe("SuiviTransaction", () => {
  const hash = ("0x" + "ab".repeat(32)) as `0x${string}`;

  it("n'affiche rien au repos", () => {
    const { container } = render(<SuiviTransaction etape={{ phase: "inactif" }} />);
    expect(container.textContent).toBe("");
  });

  it("demande de confirmer dans MetaMask pendant la signature", () => {
    render(<SuiviTransaction etape={{ phase: "signature", libelle: "Paiement" }} />);
    expect(screen.getByText("Paiement")).toBeTruthy();
    expect(screen.getByText("Confirmez dans MetaMask")).toBeTruthy();
  });

  it("propose le lien de la transaction pendant la confirmation", () => {
    render(<SuiviTransaction etape={{ phase: "confirmation", libelle: "Paiement", hash }} />);
    const lien = screen.getByRole("link", { name: "Voir la transaction" }) as HTMLAnchorElement;
    expect(lien.href).toContain(`/tx/${hash}`);
    expect(lien.href).toContain("sepolia.etherscan.io");
    // Lien externe : jamais d'accès à la fenêtre d'origine
    expect(lien.rel).toContain("noopener");
  });

  it("annonce une erreur comme une alerte, un succès comme un statut", () => {
    const { unmount } = render(<SuiviTransaction etape={{ phase: "erreur", message: "Refusée" }} />);
    expect(screen.getByRole("alert").textContent).toContain("Refusée");
    unmount();
    render(<SuiviTransaction etape={{ phase: "succes", message: "Paiement effectué." } as Etape} />);
    expect(screen.getByRole("status").textContent).toContain("Paiement effectué.");
  });
});

describe("VerifierDossier", () => {
  const dossier = { description: "Facture scolarité 2026-2027", reference: "F-12" };
  const hash = hashDossier(dossier);

  it("n'affiche aucun verdict tant que rien n'est saisi", () => {
    render(<VerifierDossier hashAttendu={hash} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("confirme que le dossier d'origine correspond à l'empreinte", async () => {
    render(<VerifierDossier hashAttendu={hash} />);
    await userEvent.type(screen.getByLabelText("Description du dossier"), dossier.description);
    await userEvent.type(screen.getByLabelText("Référence (facultatif)"), dossier.reference);
    expect(screen.getByRole("status").textContent).toContain("correspond");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("refuse un texte différent d'une seule lettre", async () => {
    render(<VerifierDossier hashAttendu={hash} />);
    await userEvent.type(screen.getByLabelText("Description du dossier"), "Facture scolarité 2026-2028");
    await userEvent.type(screen.getByLabelText("Référence (facultatif)"), dossier.reference);
    expect(screen.getByRole("alert").textContent).toContain("ne correspond pas");
  });

  it("tolère les espaces superflus saisis par l'utilisateur", async () => {
    render(<VerifierDossier hashAttendu={hash} />);
    await userEvent.type(screen.getByLabelText("Description du dossier"), "  Facture   scolarité 2026-2027  ");
    await userEvent.type(screen.getByLabelText("Référence (facultatif)"), dossier.reference);
    expect(screen.getByRole("status").textContent).toContain("correspond");
  });
});
