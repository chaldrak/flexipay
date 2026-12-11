import { creerApp } from "./app.ts";
import { creerSource } from "./chaine.ts";
import { lireConfig } from "./config.ts";
import { BLOC_DEPLOIEMENT } from "./contracts/deploiement.ts";
import { paiementEchelonneAddress } from "./contracts/PaiementEchelonne.ts";
import { creerBase } from "./db.ts";
import { creerEnvoi } from "./email.ts";
import { demarrerIndexeur, type Indexeur } from "./indexeur.ts";
import { demarrerNotifications } from "./notifications.ts";

const config = lireConfig();
const base = creerBase(config.DATABASE_URL);
let indexeur: Indexeur | undefined;
let arreterNotifications: (() => Promise<void>) | undefined;
// `app` n'existe pas encore : le journal est résolu au moment de l'envoi.
const envoyer = creerEnvoi(config, (message) => app.log.warn(message));

const app = creerApp(
  {
    verifierBase: () => base.$queryRaw`SELECT 1`,
    etatIndexeur: config.SEPOLIA_RPC_URL ? () => indexeur!.etat() : undefined,
    comptes: { base, origine: config.APP_ORIGIN, envoyer },
  },
  { logger: true },
);

app.addHook("onClose", async () => {
  await arreterNotifications?.();
  await indexeur?.arreter();
  await base.$disconnect();
});

if (config.SEPOLIA_RPC_URL) {
  indexeur = demarrerIndexeur(base, creerSource(config.SEPOLIA_RPC_URL), {
    contrat: paiementEchelonneAddress.toLowerCase(),
    blocDepart: BLOC_DEPLOIEMENT,
    journal: app.log,
  });
  arreterNotifications = demarrerNotifications(base, envoyer, {
    contrat: paiementEchelonneAddress.toLowerCase(),
    origine: config.APP_ORIGIN,
    // Pendant un rattrapage, un plan peut sembler impayé alors qu'il ne l'est plus.
    pret: () => {
      const { retard } = indexeur!.etat();
      return retard !== null && BigInt(retard) < 50n;
    },
    journal: app.log,
  });
} else {
  app.log.warn("SEPOLIA_RPC_URL absente : l'indexeur est désactivé");
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ port: config.PORT, host: config.HOST });
