// Copie les ABI compilés et les adresses déployées sur Sepolia vers l'application.
//
//   npm run compile && npm run sync-abi
//
// Sortie : app/src/contracts/*.ts (fichiers générés, ne pas modifier à la main).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CHAIN_ID = 11155111; // Sepolia
const OUT = "app/src/contracts";

const adresses = JSON.parse(
  readFileSync(`ignition/deployments/chain-${CHAIN_ID}/deployed_addresses.json`, "utf8"),
);

mkdirSync(OUT, { recursive: true });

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
  writeFileSync(`${OUT}/${nom}.ts`, source);
  console.log(`✓ ${OUT}/${nom}.ts (${adresse})`);
}
