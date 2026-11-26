# FlexiPay : paiement échelonné avec séquestre

Smart contracts d'un paiement en plusieurs échéances. Les fonds du client restent **séquestrés** dans le contrat et ne sont libérés au marchand qu'après la confirmation de livraison. Projet du TP *Smart Contracts : Hardhat, OpenZeppelin et MetaMask* (Projet 1).

> **Contrats déployés et vérifiés sur Sepolia :**
>
> - `StableTest` : [`0x49F363A1DAe06221b71D34aa4d789b0F8e287E29`](https://sepolia.etherscan.io/address/0x49F363A1DAe06221b71D34aa4d789b0F8e287E29#code)
> - `PaiementEchelonne` : [`0x4216C14a4b963Ae40b27D288aeD0f660D3fd5704`](https://sepolia.etherscan.io/address/0x4216C14a4b963Ae40b27D288aeD0f660D3fd5704#code)
>
> Compte déployeur et arbitre : `0xf766903abA505fc3D4f84f929694733A0945ab42`

## Fonctionnement

```
creerPlan → [Actif] → payerEcheance ×N → [Solde] → confirmerLivraison → [Termine]
               │                            │
            annuler                    ouvrirLitige
               ▼                            ▼
           [Annule]                   [EnLitige] → trancher → Termine ou Annule
```

| Rôle | Actions |
|---|---|
| Client | `creerPlan`, `payerEcheance`, `confirmerLivraison`, `annuler`, `ouvrirLitige` |
| Marchand | Reçoit les fonds, `ouvrirLitige` |
| Arbitre (`ARBITRE`) | `trancher`, `pause`, `unpause` |

**Règles métier** (détaillées dans [`NOTE_CONCEPTION.md`](NOTE_CONCEPTION.md)) :
- annulation : 5 % du montant déjà versé va au marchand, le reste est remboursé ;
- paiement refusé après la date limite, l'annulation reste possible ;
- la dernière échéance absorbe le reste de la division entière ;
- litige : l'arbitre donne tout au marchand, ou rembourse le client sans pénalité.

## Contenu du dépôt

| Chemin | Rôle |
|---|---|
| `contracts/StableTest.sol` | Faux stablecoin ERC20 (6 décimales), `mint` réservé au propriétaire |
| `contracts/PaiementEchelonne.sol` | Contrat principal (`AccessControl`, `ReentrancyGuard`, `Pausable`, `SafeERC20`) |
| `test/PaiementEchelonne.ts` | 21 tests (mocha + chai + ethers) |
| `ignition/modules/PaiementEchelonne.ts` | Déploiement avec Hardhat Ignition |
| `NOTE_CONCEPTION.md` | Note de conception |

## Installation

Prérequis : **Node.js 22 ou plus**.

```bash
npm install
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run compile` | Compile les contrats |
| `npm test` | Lance les 21 tests |
| `npm run coverage` | Tests avec rapport de couverture (100 % actuellement) |
| `npm run node` | Lance une blockchain locale (chain ID 31337) |
| `npm run deploy:local` | Déploie sur la blockchain locale |
| `npm run deploy:sepolia` | Déploie et vérifie sur Sepolia |

## Déploiement sur Sepolia

1. Créer un compte MetaMask **dédié aux tests**, sans vrais fonds.
2. Récupérer des ETH de test sur un faucet Sepolia.
3. Obtenir une URL RPC Sepolia (Alchemy ou Infura) et une clé API Etherscan.
4. Enregistrer les secrets dans le keystore Hardhat, jamais dans le code :

   ```bash
   npx hardhat keystore set SEPOLIA_RPC_URL
   npx hardhat keystore set SEPOLIA_PRIVATE_KEY
   npx hardhat keystore set ETHERSCAN_API_KEY
   ```

5. Déployer :

   ```bash
   npm run deploy:sepolia
   ```

   L'arbitre est par défaut le compte qui déploie. Pour en choisir un autre, passer le paramètre `arbitre` au module Ignition.

## Utiliser le contrat depuis MetaMask

1. Le propriétaire de `StableTest` appelle `mint(client, montant)` pour créditer le client.
2. Le client appelle `approve(adresse PaiementEchelonne, montant)` sur `StableTest`. Sans cette autorisation, `payerEcheance` échoue.
3. Le client appelle `creerPlan`, puis `payerEcheance` à chaque échéance.
4. Une fois le plan soldé, `confirmerLivraison` libère les fonds au marchand.

Les montants sont en unités entières (6 décimales) : `1000000` = 1 jeton.

## Sécurité

- `ReentrancyGuard` et mise à jour de l'état **avant** chaque transfert.
- `SafeERC20` pour les transferts de jetons.
- Rôles `AccessControl` : seul l'arbitre tranche et met en pause.
- Erreurs personnalisées (`error`) plutôt que des messages texte.
- Aucune donnée personnelle on-chain : seul un hash (`hashDossier`) est enregistré.
- Secrets dans le keystore Hardhat, jamais dans le dépôt.

## Limites

La blockchain garantit que les règles et l'historique ne sont pas modifiables, pas que les déclarations sont vraies. Le client peut confirmer ou contester de mauvaise foi, et l'arbitre reste un point de confiance (clé à protéger, multisig en production). La pause bloque aussi `trancher` et `confirmerLivraison` : des fonds restent gelés tant que l'arbitre ne réactive pas le contrat.
