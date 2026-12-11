import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerBase } from "../src/db.ts";
import { rattraper, type EvenementChaine, type Source } from "../src/indexeur.ts";
import { URL_TEST } from "./base-de-test.ts";

const base = creerBase(URL_TEST);
const contrat = "0x" + "c".repeat(40);
const options = { contrat, blocDepart: 100n, confirmations: 5n };

beforeEach(async () => {
  await base.echeance.deleteMany();
  await base.plan.deleteMany();
  await base.evenement.deleteMany();
  await base.indexerState.deleteMany();
});
afterAll(() => base.$disconnect());

let compteur = 0;
function evenement<N extends EvenementChaine["nom"]>(
  bloc: bigint,
  nom: N,
  args: Extract<EvenementChaine, { nom: N }>["args"],
): EvenementChaine {
  compteur++;
  return {
    nom,
    args,
    bloc,
    transaction: "0x" + compteur.toString(16).padStart(64, "0"),
    indexJournal: 0,
    horodatage: new Date("2026-12-01T00:00:00Z"),
  } as EvenementChaine;
}

const creation = (bloc: bigint, planId = 0n) =>
  evenement(bloc, "PlanCree", {
    planId,
    client: "0x" + "A".repeat(40),
    marchand: "0x" + "B".repeat(40),
    montantTotal: 100n,
    nbEcheances: 2,
    dateLimite: 2_000_000_000n,
    hashDossier: "0x" + "d".repeat(64),
  });
const paiement = (bloc: bigint, numero: number) =>
  evenement(bloc, "EcheancePayee", { planId: 0n, numero, montant: 50n });

function fausseChaine(evenements: EvenementChaine[], tete = 1000n, plageMax = 1_000_000n): Source {
  return {
    dernierBloc: async () => tete,
    evenements: async (de, a) => {
      if (a - de + 1n > plageMax) throw new Error("plage trop grande");
      return evenements.filter((e) => e.bloc >= de && e.bloc <= a);
    },
  };
}

const lirePlan = () => base.plan.findUniqueOrThrow({ where: { contrat_planId: { contrat, planId: 0n } } });

describe("indexeur", () => {
  it("reconstitue un plan soldé puis terminé", async () => {
    const chaine = fausseChaine([
      creation(110n),
      paiement(120n, 1),
      paiement(130n, 2),
      evenement(130n + 1n, "PlanSolde", { planId: 0n }),
      evenement(140n, "LivraisonConfirmee", { planId: 0n, montantMarchand: 100n }),
    ]);
    await rattraper(base, chaine, options);

    const plan = await lirePlan();
    expect(plan.etat).toBe("Termine");
    expect(plan.echeancesPayees).toBe(2);
    expect(plan.montantVerse.toString()).toBe("100");
    expect(plan.client).toBe("0x" + "a".repeat(40));
    expect(await base.echeance.count()).toBe(2);
  });

  it.each([
    [true, "Termine"],
    [false, "Annule"],
  ])("applique la décision de l'arbitre (marchand : %s)", async (enFaveurDuMarchand, etat) => {
    await rattraper(
      base,
      fausseChaine([
        creation(110n),
        evenement(120n, "LitigeOuvert", { planId: 0n, par: "0x" + "a".repeat(40) }),
        evenement(130n, "LitigeTranche", { planId: 0n, enFaveurDuMarchand }),
      ]),
      options,
    );
    expect((await lirePlan()).etat).toBe(etat);
  });

  it("n'applique pas deux fois les mêmes événements", async () => {
    const chaine = fausseChaine([creation(110n), paiement(120n, 1)]);
    await rattraper(base, chaine, options);
    // On force la relecture depuis le début.
    await base.indexerState.deleteMany();
    await rattraper(base, chaine, options);

    expect((await lirePlan()).montantVerse.toString()).toBe("50");
    expect(await base.evenement.count()).toBe(2);
  });

  it("attend les confirmations, puis reprend où il s'était arrêté", async () => {
    const evenements = [creation(110n), paiement(998n, 1)];
    const premier = await rattraper(base, fausseChaine(evenements, 1000n), options);
    expect(premier).toEqual({ dernierBlocTraite: 995n, retard: 5n });
    expect((await lirePlan()).echeancesPayees).toBe(0);

    await rattraper(base, fausseChaine(evenements, 1010n), options);
    expect((await lirePlan()).echeancesPayees).toBe(1);
  });

  it("réduit la plage quand le RPC la refuse", async () => {
    await rattraper(base, fausseChaine([creation(110n), paiement(900n, 1)], 1000n, 50n), options);
    expect((await lirePlan()).echeancesPayees).toBe(1);
  });

  it("n'avance pas si la lecture échoue", async () => {
    const panne: Source = {
      dernierBloc: async () => 1000n,
      evenements: async () => {
        throw new Error("RPC en panne");
      },
    };
    await expect(rattraper(base, panne, options)).rejects.toThrow("RPC en panne");
    expect(await base.indexerState.count()).toBe(0);
  });
});
