// Copie les ABI compilés et les adresses déployées sur Sepolia vers l'application et l'API.
//
//   npm run compile && npm run sync-abi
//
// Sortie : app/src/contracts/*.ts et api/src/contracts/*.ts (fichiers générés, ne pas modifier à la main).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CHAIN_ID = 11155111; // Sepolia
const SORTIES = ["app/src/contracts", "api/src/contracts"];

const adresses = JSON.parse(
  readFileSync(`ignition/deployments/chain-${CHAIN_ID}/deployed_addresses.json`, "utf8"),
);

for (const dossier of SORTIES) mkdirSync(dossier, { recursive: true });

for (const nom of ["StableTest", "PaiementEchelonne"]) {
  const artefact = JSON.parse(
    readFileSync(`artifacts/contracts/${nom}.sol/${nom}.json`, "utf8"),
  );
  const adresse = adresses[`PaiementEchelonneModule#${nom}`];
  if (!adresse) throw new Error(`Adresse introuvable pour ${nom}`);

  const source = `// Fichier généré par scripts/sync-abi.mjs : ne pas modifier à la main.
export const ${nom[0].toLowerCase()}${nom.slice(1)}Address = "${adresse}" as const;

export const ${nom[0].toLowerCase()}${nom.slice(1)}Abi = ${JSON.stringify(artefact.abi, null, 2)} as const;
`;
  for (const dossier of SORTIES) {
    writeFileSync(`${dossier}/${nom}.ts`, source);
    console.log(`✓ ${dossier}/${nom}.ts (${adresse})`);
  }
}

// L'indexeur commence à lire au premier bloc du déploiement.
const journal = readFileSync(`ignition/deployments/chain-${CHAIN_ID}/journal.jsonl`, "utf8");
const blocs = [...journal.matchAll(/"blockNumber":(\d+)/g)].map((m) => Number(m[1]));
if (blocs.length === 0) throw new Error("Bloc de déploiement introuvable dans le journal Ignition");
writeFileSync(
  "api/src/contracts/deploiement.ts",
  `// Fichier généré par scripts/sync-abi.mjs : ne pas modifier à la main.
export const BLOC_DEPLOIEMENT = ${Math.min(...blocs)}n;
`,
);
