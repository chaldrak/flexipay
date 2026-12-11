import { describe, expect, it } from "vitest";
import {
  actionsPossibles,
  calculerAnnulation,
  enRetard,
  lirePlan,
  montantsEcheances,
  progression,
  rolesDans,
  trierRecentsDabord,
  type PlanBrut,
  idsALire,
} from "./plans";

const CLIENT = "0xf766903abA505fc3D4f84f929694733A0945ab42";
const MARCHAND = "0x6b5Ec6BaD49f36b7776208816adC60789f9a24bD";
const HASH = "0x0d811dac240d907cbf2d390f42d830d276a9ef8b0e15bace939984c3534ae1ff";

function brut(surcharges: Partial<Record<number, unknown>> = {}): PlanBrut {
  const base: unknown[] = [CLIENT, MARCHAND, 1000n, 250n, 4, 1, 2000n, 0, HASH];
  for (const [i, v] of Object.entries(surcharges)) base[Number(i)] = v;
  return base as unknown as PlanBrut;
}

describe("lirePlan", () => {
  it("convertit le tuple du contrat en plan lisible", () => {
    const plan = lirePlan(7n, brut());
    expect(plan.id).toBe(7n);
    expect(plan.client).toBe(CLIENT);
    expect(plan.montantTotal).toBe(1000n);
    expect(plan.echeancesPayees).toBe(1);
    expect(plan.etat).toBe("Actif");
  });

  it("traduit chaque valeur d'état du contrat", () => {
    const noms = ["Actif", "Solde", "EnLitige", "Termine", "Annule"];
    noms.forEach((nom, i) => expect(lirePlan(0n, brut({ 7: i })).etat).toBe(nom));
  });

  it("refuse un état inconnu plutôt que de l'afficher faux", () => {
    expect(() => lirePlan(0n, brut({ 7: 9 }))).toThrow(/inconnu/);
  });
});

describe("rolesDans", () => {
  it("reconnaît le client et le marchand sans tenir compte de la casse", () => {
    const plan = lirePlan(0n, brut());
    expect(rolesDans(plan, CLIENT.toLowerCase())).toEqual(["client"]);
    expect(rolesDans(plan, MARCHAND.toUpperCase().replace("0X", "0x"))).toEqual(["marchand"]);
  });

  it("renvoie une liste vide pour un tiers", () => {
    const plan = lirePlan(0n, brut());
    expect(rolesDans(plan, "0x0000000000000000000000000000000000000001")).toEqual([]);
  });
});

describe("progression", () => {
  it("calcule le pourcentage versé", () => {
    expect(progression(lirePlan(0n, brut()))).toBe(25);
    expect(progression(lirePlan(0n, brut({ 3: 1000n })))).toBe(100);
    expect(progression(lirePlan(0n, brut({ 3: 0n })))).toBe(0);
  });

  it("ne divise pas par zéro", () => {
    expect(progression(lirePlan(0n, brut({ 2: 0n, 3: 0n })))).toBe(0);
  });

  it("reste exacte sur de grands montants (pas d'arrondi flottant)", () => {
    const total = 9_007_199_254_740_994n; // au-delà de 2^53, pair : la moitié est exacte
    expect(progression(lirePlan(0n, brut({ 2: total, 3: total / 2n })))).toBe(50);
  });

  it("arrondit vers le bas : 100 % seulement quand tout est versé", () => {
    expect(progression(lirePlan(0n, brut({ 2: 1000n, 3: 999n })))).toBe(99);
    expect(progression(lirePlan(0n, brut({ 2: 1000n, 3: 1000n })))).toBe(100);
  });
});

describe("montantsEcheances", () => {
  it("répartit à l'identique quand la division tombe juste", () => {
    expect(montantsEcheances(1000n, 4)).toEqual([250n, 250n, 250n, 250n]);
  });

  it("fait absorber le reste par la dernière échéance (comme le contrat)", () => {
    expect(montantsEcheances(1000n, 3)).toEqual([333n, 333n, 334n]);
  });

  it("la somme des échéances est toujours le total", () => {
    for (const [total, n] of [[1000n, 3], [1n, 1], [999_999_999n, 7], [10n, 10]] as const) {
      const somme = montantsEcheances(total, n).reduce((a, b) => a + b, 0n);
      expect(somme).toBe(total);
    }
  });

  it("renvoie une liste vide sans échéance", () => {
    expect(montantsEcheances(1000n, 0)).toEqual([]);
  });
});

describe("enRetard", () => {
  it("n'est vrai que pour un plan actif dont la date limite est passée", () => {
    const actif = lirePlan(0n, brut({ 6: 2000n }));
    expect(enRetard(actif, 1999n)).toBe(false);
    expect(enRetard(actif, 2000n)).toBe(false); // le contrat accepte jusqu'à la date limite incluse
    expect(enRetard(actif, 2001n)).toBe(true);
  });

  it("ignore les plans qui ne reçoivent plus de paiements", () => {
    const solde = lirePlan(0n, brut({ 6: 2000n, 7: 1 }));
    expect(enRetard(solde, 9999n)).toBe(false);
  });
});

describe("trierRecentsDabord", () => {
  it("met les identifiants les plus grands en premier, sans modifier l'entrée", () => {
    const plans = [0n, 2n, 1n].map((id) => lirePlan(id, brut()));
    expect(trierRecentsDabord(plans).map((p) => p.id)).toEqual([2n, 1n, 0n]);
    expect(plans.map((p) => p.id)).toEqual([0n, 2n, 1n]);
  });
});

describe("calculerAnnulation", () => {
  it("applique la pénalité de 5 % (500 points de base) comme le contrat", () => {
    // Même cas que le test du contrat : 500 versés, 25 pour le marchand, 475 remboursés
    expect(calculerAnnulation(500n, 500n)).toEqual({ penalite: 25n, remboursement: 475n });
  });

  it("arrondit la pénalité vers le bas, comme la division entière de Solidity", () => {
    // 250 × 5 % = 12,5 : le contrat retient 12 et rembourse 238
    expect(calculerAnnulation(250n, 500n)).toEqual({ penalite: 12n, remboursement: 238n });
  });

  it("la pénalité et le remboursement redonnent toujours le montant versé", () => {
    for (const verse of [0n, 1n, 19n, 20n, 999n, 1_000_000_000n]) {
      const { penalite, remboursement } = calculerAnnulation(verse, 500n);
      expect(penalite + remboursement).toBe(verse);
    }
  });

  it("ne retient rien quand rien n'a été versé", () => {
    expect(calculerAnnulation(0n, 500n)).toEqual({ penalite: 0n, remboursement: 0n });
  });
});

describe("actionsPossibles", () => {
  const avecEtat = (etat: number) => lirePlan(0n, brut({ 7: etat }));

  it("plan actif : le client peut payer et annuler, le marchand rien", () => {
    expect(actionsPossibles(avecEtat(0), ["client"], false)).toEqual(["payer", "annuler"]);
    expect(actionsPossibles(avecEtat(0), ["marchand"], false)).toEqual([]);
  });

  it("plan soldé : le client confirme ou conteste, le marchand peut seulement contester", () => {
    expect(actionsPossibles(avecEtat(1), ["client"], false)).toEqual(["confirmerLivraison", "ouvrirLitige"]);
    expect(actionsPossibles(avecEtat(1), ["marchand"], false)).toEqual(["ouvrirLitige"]);
  });

  it("plan en litige : seul l'arbitre agit", () => {
    expect(actionsPossibles(avecEtat(2), ["client"], false)).toEqual([]);
    expect(actionsPossibles(avecEtat(2), ["marchand"], false)).toEqual([]);
    expect(actionsPossibles(avecEtat(2), [], true)).toEqual(["trancher"]);
  });

  it("plans terminés ou annulés : plus aucune action, même pour l'arbitre", () => {
    for (const etat of [3, 4]) {
      expect(actionsPossibles(avecEtat(etat), ["client"], true)).toEqual([]);
    }
  });

  it("un tiers sans rôle n'a aucune action, hors arbitrage", () => {
    for (const etat of [0, 1, 2, 3, 4]) {
      expect(actionsPossibles(avecEtat(etat), [], false)).toEqual([]);
    }
  });

  it("l'arbitre ne peut trancher qu'un litige, et cumule avec ses actions de client", () => {
    expect(actionsPossibles(avecEtat(0), [], true)).toEqual([]);
    expect(actionsPossibles(avecEtat(2), ["client"], true)).toEqual(["trancher"]);
  });
});

describe("idsALire", () => {
  it("sans index, lit tous les plans", () => {
    expect(idsALire(3n, null, 500n)).toEqual({ ids: [0n, 1n, 2n], tronque: false });
  });

  it("sans index, se limite aux plus récents", () => {
    expect(idsALire(5n, null, 2n)).toEqual({ ids: [3n, 4n], tronque: true });
  });

  it("avec un index à jour, ne lit que les plans du compte", () => {
    expect(idsALire(10n, { nbIndexes: 10n, ids: [7n, 2n] }, 500n)).toEqual({ ids: [2n, 7n], tronque: false });
  });

  it("ajoute les plans pas encore indexés", () => {
    expect(idsALire(10n, { nbIndexes: 8n, ids: [2n] }, 500n).ids).toEqual([2n, 8n, 9n]);
  });

  it("avec un index vide, lit tout", () => {
    expect(idsALire(3n, { nbIndexes: 0n, ids: [] }, 500n).ids).toEqual([0n, 1n, 2n]);
  });

  it("ignore un identifiant que le contrat ne connaît pas", () => {
    expect(idsALire(2n, { nbIndexes: 9n, ids: [1n, 8n] }, 500n).ids).toEqual([1n]);
  });

  it("garde les plus récents quand le compte en a trop", () => {
    expect(idsALire(10n, { nbIndexes: 10n, ids: [1n, 2n, 3n] }, 2n)).toEqual({ ids: [2n, 3n], tronque: true });
  });
});
