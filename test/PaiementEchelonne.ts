import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const Etat = { Actif: 0n, Solde: 1n, EnLitige: 2n, Termine: 3n, Annule: 4n };
const HASH = ethers.keccak256(ethers.toUtf8Bytes("dossier-demo"));

async function deployFixture() {
  const [owner, client, marchand, arbitre, tiers] = await ethers.getSigners();

  const token = await ethers.deployContract("StableTest");
  const plan = await ethers.deployContract("PaiementEchelonne", [
    await token.getAddress(),
    arbitre.address,
  ]);

  await token.mint(client.address, 10_000n);
  await token.connect(client).approve(await plan.getAddress(), 10_000n);

  const dateLimite = BigInt(await networkHelpers.time.latest()) + 30n * 24n * 3600n;

  // Plan 0 : 1000 en 4 échéances de 250
  async function creerPlan(total = 1000n, nb = 4) {
    await plan.connect(client).creerPlan(marchand.address, total, nb, dateLimite, HASH);
    return (await plan.nbPlans()) - 1n;
  }

  async function payerTout(id: bigint, nb: number) {
    for (let i = 0; i < nb; i++) await plan.connect(client).payerEcheance(id);
  }

  return { owner, client, marchand, arbitre, tiers, token, plan, dateLimite, creerPlan, payerTout };
}

describe("PaiementEchelonne", function () {
  it("déroule un plan complet : création, échéances, livraison, le marchand reçoit le total", async function () {
    const { plan, token, client, marchand, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    expect((await plan.plans(id)).etat).to.equal(Etat.Solde);
    expect(await token.balanceOf(await plan.getAddress())).to.equal(1000n);

    await expect(plan.connect(client).confirmerLivraison(id))
      .to.emit(plan, "LivraisonConfirmee")
      .withArgs(id, 1000n);

    expect(await token.balanceOf(marchand.address)).to.equal(1000n);
    expect((await plan.plans(id)).etat).to.equal(Etat.Termine);
  });

  it("émet PlanCree et enregistre le hash du dossier", async function () {
    const { plan, client, marchand, dateLimite } = await networkHelpers.loadFixture(deployFixture);

    await expect(plan.connect(client).creerPlan(marchand.address, 1000n, 4, dateLimite, HASH))
      .to.emit(plan, "PlanCree")
      .withArgs(0n, client.address, marchand.address, 1000n, 4, dateLimite, HASH);

    expect((await plan.plans(0n)).hashDossier).to.equal(HASH);
  });

  it("refuse un plan invalide (marchand nul, 0 échéance, date passée)", async function () {
    const { plan, client, marchand, dateLimite } = await networkHelpers.loadFixture(deployFixture);

    await expect(
      plan.connect(client).creerPlan(ethers.ZeroAddress, 1000n, 4, dateLimite, HASH),
    ).to.be.revertedWithCustomError(plan, "AdresseInvalide");
    await expect(
      plan.connect(client).creerPlan(marchand.address, 1000n, 0, dateLimite, HASH),
    ).to.be.revertedWithCustomError(plan, "MontantInvalide");
    await expect(
      plan.connect(client).creerPlan(marchand.address, 1000n, 4, 1n, HASH),
    ).to.be.revertedWithCustomError(plan, "DateDepassee");
  });

  it("le marchand ne peut pas retirer l'argent avant la confirmation de livraison", async function () {
    const { plan, token, marchand, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);

    await expect(plan.connect(marchand).confirmerLivraison(id)).to.be.revertedWithCustomError(
      plan,
      "NonAutorise",
    );
    expect(await token.balanceOf(marchand.address)).to.equal(0n);
  });

  it("un tiers ne peut ni payer à la place du client ni confirmer la livraison", async function () {
    const { plan, tiers, creerPlan, payerTout } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await expect(plan.connect(tiers).payerEcheance(id)).to.be.revertedWithCustomError(
      plan,
      "NonAutorise",
    );

    await payerTout(id, 4);
    await expect(plan.connect(tiers).confirmerLivraison(id)).to.be.revertedWithCustomError(
      plan,
      "NonAutorise",
    );
  });

  it("l'annulation rembourse le bon montant, pénalité de 5 % déduite et versée au marchand", async function () {
    const { plan, token, client, marchand, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 2); // 500 versés

    await expect(plan.connect(client).annuler(id))
      .to.emit(plan, "PlanAnnule")
      .withArgs(id, 475n, 25n);

    expect(await token.balanceOf(marchand.address)).to.equal(25n);
    expect(await token.balanceOf(client.address)).to.equal(10_000n - 500n + 475n);
    expect((await plan.plans(id)).etat).to.equal(Etat.Annule);
  });

  it("refuse le paiement après la date limite mais permet encore l'annulation", async function () {
    const { plan, client, creerPlan } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await plan.connect(client).payerEcheance(id);
    await networkHelpers.time.increase(31 * 24 * 3600);

    await expect(plan.connect(client).payerEcheance(id)).to.be.revertedWithCustomError(
      plan,
      "DateDepassee",
    );
    await expect(plan.connect(client).annuler(id)).to.emit(plan, "PlanAnnule");
  });

  it("la dernière échéance absorbe le reste de la division (1000 en 3 : 333, 333, 334)", async function () {
    const { plan, client, creerPlan } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan(1000n, 3);
    await expect(plan.connect(client).payerEcheance(id)).to.emit(plan, "EcheancePayee").withArgs(id, 1n, 333n);
    await expect(plan.connect(client).payerEcheance(id)).to.emit(plan, "EcheancePayee").withArgs(id, 2n, 333n);
    await expect(plan.connect(client).payerEcheance(id)).to.emit(plan, "EcheancePayee").withArgs(id, 3n, 334n);

    expect((await plan.plans(id)).montantVerse).to.equal(1000n);
  });

  it("refuse de sauter une étape : confirmer la livraison depuis Actif échoue", async function () {
    const { plan, client, creerPlan } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await expect(plan.connect(client).confirmerLivraison(id)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );
  });

  it("refuse une double clôture et un paiement après le solde", async function () {
    const { plan, client, creerPlan, payerTout } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    await plan.connect(client).confirmerLivraison(id);

    await expect(plan.connect(client).confirmerLivraison(id)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );
    await expect(plan.connect(client).payerEcheance(id)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );
  });

  it("litige tranché en faveur du marchand : il reçoit le total", async function () {
    const { plan, token, client, marchand, arbitre, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    await expect(plan.connect(marchand).ouvrirLitige(id))
      .to.emit(plan, "LitigeOuvert")
      .withArgs(id, marchand.address);

    await plan.connect(arbitre).trancher(id, true);
    expect(await token.balanceOf(marchand.address)).to.equal(1000n);
    expect((await plan.plans(id)).etat).to.equal(Etat.Termine);
    expect(await token.balanceOf(client.address)).to.equal(9_000n);
  });

  it("litige tranché en faveur du client : remboursement total sans pénalité", async function () {
    const { plan, token, client, arbitre, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    await plan.connect(client).ouvrirLitige(id);

    await plan.connect(arbitre).trancher(id, false);
    expect(await token.balanceOf(client.address)).to.equal(10_000n);
    expect((await plan.plans(id)).etat).to.equal(Etat.Annule);
  });

  it("seul l'arbitre peut trancher un litige", async function () {
    const { plan, client, marchand, tiers, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    await plan.connect(client).ouvrirLitige(id);

    for (const intrus of [client, marchand, tiers]) {
      await expect(plan.connect(intrus).trancher(id, true)).to.be.revertedWithCustomError(
        plan,
        "AccessControlUnauthorizedAccount",
      );
    }
  });

  it("rien ne fonctionne quand le contrat est en pause", async function () {
    const { plan, client, marchand, arbitre, dateLimite, creerPlan } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await plan.connect(arbitre).pause();

    await expect(
      plan.connect(client).creerPlan(marchand.address, 1000n, 4, dateLimite, HASH),
    ).to.be.revertedWithCustomError(plan, "EnforcedPause");
    await expect(plan.connect(client).payerEcheance(id)).to.be.revertedWithCustomError(
      plan,
      "EnforcedPause",
    );
    await expect(plan.connect(client).annuler(id)).to.be.revertedWithCustomError(
      plan,
      "EnforcedPause",
    );

    await plan.connect(arbitre).unpause();
    await expect(plan.connect(client).payerEcheance(id)).to.emit(plan, "EcheancePayee");
  });

  it("un tiers ne peut pas annuler le plan d'un client", async function () {
    const { plan, tiers, marchand, creerPlan } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    for (const intrus of [tiers, marchand]) {
      await expect(plan.connect(intrus).annuler(id)).to.be.revertedWithCustomError(
        plan,
        "NonAutorise",
      );
    }
  });

  it("on ne peut pas annuler un plan déjà soldé", async function () {
    const { plan, client, creerPlan, payerTout } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4);
    await expect(plan.connect(client).annuler(id)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );
  });

  it("refuse d'ouvrir un litige pour un tiers ou depuis l'état Actif", async function () {
    const { plan, client, tiers, creerPlan, payerTout } =
      await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    // Plan encore Actif : même le client ne peut pas ouvrir de litige
    await expect(plan.connect(client).ouvrirLitige(id)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );

    await payerTout(id, 4);
    await expect(plan.connect(tiers).ouvrirLitige(id)).to.be.revertedWithCustomError(
      plan,
      "NonAutorise",
    );
  });

  it("l'arbitre ne peut pas trancher un plan qui n'est pas en litige", async function () {
    const { plan, arbitre, creerPlan, payerTout } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await payerTout(id, 4); // Solde, mais aucun litige ouvert
    await expect(plan.connect(arbitre).trancher(id, true)).to.be.revertedWithCustomError(
      plan,
      "EtatInvalide",
    );
  });

  it("un plan inexistant est refusé avec PlanInconnu", async function () {
    const { plan, client } = await networkHelpers.loadFixture(deployFixture);

    await expect(plan.connect(client).payerEcheance(42n)).to.be.revertedWithCustomError(
      plan,
      "PlanInconnu",
    );
    await expect(plan.montantProchaineEcheance(42n)).to.be.revertedWithCustomError(
      plan,
      "PlanInconnu",
    );
  });

  it("le constructeur refuse les adresses nulles", async function () {
    const { plan, token, arbitre } = await networkHelpers.loadFixture(deployFixture);

    await expect(
      ethers.deployContract("PaiementEchelonne", [ethers.ZeroAddress, arbitre.address]),
    ).to.be.revertedWithCustomError(plan, "AdresseInvalide");
    await expect(
      ethers.deployContract("PaiementEchelonne", [await token.getAddress(), ethers.ZeroAddress]),
    ).to.be.revertedWithCustomError(plan, "AdresseInvalide");
  });

  it("la révocation de l'approbation bloque le paiement, une nouvelle approbation le rétablit", async function () {
    const { plan, token, client, creerPlan } = await networkHelpers.loadFixture(deployFixture);

    const id = await creerPlan();
    await plan.connect(client).payerEcheance(id); // 250 prélevés, il reste 9750 d'allowance

    await token.connect(client).approve(await plan.getAddress(), 0n); // révocation
    await expect(plan.connect(client).payerEcheance(id)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientAllowance",
    );
    expect((await plan.plans(id)).echeancesPayees).to.equal(1n); // rien n'a changé

    await token.connect(client).approve(await plan.getAddress(), 250n);
    await expect(plan.connect(client).payerEcheance(id)).to.emit(plan, "EcheancePayee");
  });

  it("StableTest : 6 décimales et mint réservé au propriétaire", async function () {
    const { token, tiers } = await networkHelpers.loadFixture(deployFixture);

    expect(await token.decimals()).to.equal(6n);
    await expect(token.connect(tiers).mint(tiers.address, 1n)).to.be.revertedWithCustomError(
      token,
      "OwnableUnauthorizedAccount",
    );
  });
});
