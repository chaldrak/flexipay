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
| `test/PaiementEchelonne.ts` | 22 tests (mocha + chai + ethers), couverture à 100 % |
| `ignition/modules/PaiementEchelonne.ts` | Module de déploiement Hardhat Ignition |
| `ignition/deployments/` | Journal et adresses des déploiements (généré par Ignition) |
| `hardhat.config.ts` | Configuration : compilateur, réseaux, vérification Etherscan |
| `NOTE_CONCEPTION.md` | Note de conception |
| `app/` | Application web React (voir [Application web](#application-web)) |
| `scripts/sync-abi.mjs` | Copie les ABI et les adresses vers l'application |
| `PLAN_APPLICATION.md` | Plan de l'application et jalons |

## Installation

Prérequis : **Node.js 22 ou plus**.

```bash
npm install
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run compile` | Compile les contrats |
| `npm test` | Lance les 22 tests |
| `npm run coverage` | Tests avec rapport de couverture (100 % actuellement) |
| `npm run node` | Lance une blockchain locale (chain ID 31337) |
| `npm run deploy:local` | Déploie sur la blockchain locale |
| `npm run deploy:sepolia` | Déploie et vérifie sur Sepolia |

## Application web

Interface React (Vite, wagmi, viem) située dans `app/`. Elle lit et écrit directement dans les contrats déployés sur Sepolia ; l'[API](#api-en-cours) sert aux profils et accélère la liste des plans, mais reste facultative.

Prérequis : **Node.js 22.12 ou plus**, **pnpm** et l'extension **MetaMask**.

```bash
cd app
pnpm install
pnpm dev          # ouvrir l'adresse affichée (par défaut http://localhost:5173)
```

| Commande (dans `app/`) | Effet |
|---|---|
| `pnpm dev` | Serveur de développement |
| `pnpm build` | Version de production dans `app/dist/` |
| `pnpm preview` | Sert localement la version de production |
| `pnpm typecheck` | Vérifie les types |
| `pnpm test` | Lance les tests (vitest) |

| Page | Rôle |
|---|---|
| `/` | Plans du compte connecté, avec la progression des versements |
| `/nouveau` | Création d'un plan |
| `/plans/:id` | Détail d'un plan et actions : paiement, livraison, annulation, litige |
| `/arbitrage` | Litiges à trancher et pause du contrat (arbitre) |
| `/profil` | Profil du compte (nécessite l'API) |
| `/verifier` | Vérification publique d'un plan, sans wallet |

**RPC (facultatif).** Par défaut, l'application utilise un RPC public, lent et limité en débit. Pour en utiliser un autre, copier `app/.env.example` vers `app/.env` et renseigner `VITE_SEPOLIA_RPC_URL`. Cette valeur est visible par les visiteurs : restreindre la clé à votre domaine et ne jamais y mettre de clé privée.

**Après une modification des contrats** et leur redéploiement, régénérer les ABI et les adresses de l'application, depuis la racine :

```bash
npm run compile && npm run sync-abi
```

## API (en cours)

Backend Fastify, Prisma et PostgreSQL situé dans `api/`. Il gère les **comptes** (connexion par signature du wallet, SIWE, et profil), **indexe** les plans de la blockchain dans PostgreSQL et envoie des **notifications par e-mail**. L'application web fonctionne aussi sans lui, les profils sont alors indisponibles.

| Route | Rôle |
|---|---|
| `POST /auth/nonce`, `POST /auth/verify`, `POST /auth/logout` | Connexion par signature, session dans un cookie `httpOnly` |
| `GET /me`, `PUT /me` | Son propre profil |
| `GET /profils/:adresse` | Nom public d'une adresse (jamais l'e-mail) |
| `GET /plans`, `GET /plans/:id` | Ses propres plans, tels qu'indexés (`?role=client` ou `marchand`) |
| `GET /email/confirmer` | Confirmation de l'adresse e-mail (lien reçu par e-mail) |
| `GET /score/:adresse` | Score de fiabilité d'un client (public) |
| `GET /health` | État du service et retard de l'indexeur |

Les noms affichés ne sont pas vérifiés : l'adresse reste la référence. Un profil ne donne aucun droit sur les fonds.

Prérequis : **pnpm** et **Docker**.

```bash
cd api
pnpm install
cp .env.example .env
pnpm db:up                          # PostgreSQL sur le port 5440
pnpm db:migrate && pnpm db:generate
pnpm dev                            # http://127.0.0.1:3001/health
```

L'application web transmet les appels `/api` à ce serveur. Ouvrir l'application à l'adresse indiquée par `APP_ORIGIN` (par défaut `http://localhost:5173`), sinon la signature est refusée.

`pnpm test` lance les tests (la base doit tourner), `pnpm db:down` arrête la base.

### Indexeur

Au démarrage, l'API lit les événements du contrat depuis le bloc de déploiement, puis toutes les 15 secondes, en restant 5 blocs en arrière pour éviter les réorganisations. Elle utilise le nœud `SEPOLIA_RPC_URL` de `api/.env` ; si la variable est vide, l'indexeur est désactivé.

La blockchain reste la référence : les tables `Plan`, `Echeance`, `Evenement` et `IndexerState` peuvent être vidées, elles se reconstruisent au redémarrage. Quand on est connecté à son profil, l'application web demande à l'API **quels** plans lire, puis lit leur état sur la blockchain : l'affichage n'a jamais le retard de l'indexeur. Sans l'API, elle lit tous les plans.

### Notifications par e-mail

| Message | Destinataire | Quand |
|---|---|---|
| Confirmation d'adresse | Le titulaire du profil | À l'enregistrement d'une nouvelle adresse |
| Paiement enregistré | Client et marchand | Après chaque échéance payée |
| Date limite proche | Client | 7 jours puis 1 jour avant, si le plan n'est pas soldé |

Rien n'est envoyé tant que l'adresse n'est pas confirmée. Le contrat n'a qu'une date limite par plan, pas une date par échéance. Les notifications nécessitent l'indexeur.

**Configurer Brevo :**

1. Créer un compte sur [brevo.com](https://www.brevo.com).
2. Dans « Senders », ajouter et valider l'adresse d'expédition.
3. Dans « SMTP & API », créer une **clé API** (elle commence par `xkeysib-`, ce n'est pas la clé SMTP).
4. Renseigner `BREVO_API_KEY` et `EMAIL_EXPEDITEUR` dans `api/.env`, puis relancer l'API.

Sans clé, les e-mails sont affichés dans le terminal de l'API au lieu d'être envoyés. Les notifications sur téléphone viendront avec l'application mobile (jalon 2.5).

### Score de fiabilité

Part des plans d'un client qu'il a payés en entier, sur 100. Un plan annulé, ou dont la date limite est passée sans qu'il soit soldé, compte comme un échec ; un plan en cours ne compte pas. Il s'affiche dans le détail d'un plan.

C'est une indication, pas une garantie : un client peut gonfler son score en créant de petits plans avec une seconde adresse qui lui appartient.

## Outils et services : à quoi sert chaque chose

### Pour développer et tester

| Outil | Rôle |
|---|---|
| **Solidity** | Langage des smart contracts. Le compilateur `solc` le transforme en bytecode exécutable par la blockchain. |
| **Hardhat 3** | Environnement de développement : compile, lance une blockchain locale simulée, exécute les tests, déploie. |
| **OpenZeppelin Contracts** | Bibliothèque de contrats audités (`ERC20`, `AccessControl`, `ReentrancyGuard`, `Pausable`, `SafeERC20`), réutilisés au lieu d'être réécrits. |
| **ethers.js** | Bibliothèque TypeScript pour parler aux contrats depuis les tests. |
| **mocha + chai** | Cadre de test (`describe` / `it`) et assertions (`expect`). |
| **Hardhat Ignition** | Système de déploiement déclaratif : décrit les contrats à déployer, journalise chaque étape et peut **reprendre** un déploiement interrompu. |
| **Keystore Hardhat** | Coffre chiffré par mot de passe qui stocke les secrets (clé privée, URL RPC, clé API). Il évite de les écrire dans le code ou dans un fichier `.env`. |

### Pour le réseau public

| Service | Rôle |
|---|---|
| **Ethereum** | Blockchain publique sur laquelle sont exécutés les contrats. |
| **Sepolia** | **Réseau de test** d'Ethereum. Il fonctionne comme le réseau principal, mais ses ETH n'ont aucune valeur et sont gratuits. On y déploie sans risque financier. |
| **MetaMask** | Portefeuille (wallet) dans le navigateur. Il détient la clé privée du compte et **signe les transactions** envoyées par l'utilisateur. |
| **Faucet (Google Cloud Web3)** | Distributeur gratuit d'ETH de test. Il envoie des Sepolia ETH à une adresse, pour payer le **gas** (frais de transaction) du déploiement. |
| **Alchemy** | Fournisseur de **nœud RPC**. Hardhat n'héberge pas de nœud Sepolia : il envoie ses requêtes (déploiement, lecture) à l'URL RPC d'Alchemy, qui les relaie à la blockchain. |
| **Etherscan (Sepolia)** | **Explorateur** de blockchain : affiche les transactions, les soldes et les événements. Il publie aussi le code source **vérifié** d'un contrat, ce qui le rend lisible et utilisable (onglets Read et Write Contract). |
| **Sourcify / Blockscout** | Services de vérification alternatifs. Hardhat y soumet aussi le code. |

### Les trois secrets

| Variable du keystore | Contenu | Utilisation |
|---|---|---|
| `SEPOLIA_PRIVATE_KEY` | Clé privée du compte de test MetaMask | Hardhat signe les transactions de déploiement |
| `SEPOLIA_RPC_URL` | URL du nœud Sepolia chez Alchemy | Hardhat envoie ses requêtes au réseau |
| `ETHERSCAN_API_KEY` | Clé API Etherscan | Vérification du code source |

Aucun n'est stocké dans le dépôt : le keystore se trouve dans le dossier de configuration de l'utilisateur.

## Processus de déploiement sur Sepolia

1. **Compte de test.** Créer un compte MetaMask **dédié aux tests**, sans vrais fonds, car sa clé privée sera exportée vers le keystore.
2. **Réseau Sepolia.** Afficher les réseaux de test dans MetaMask et sélectionner **Sepolia**.
3. **ETH de test.** Copier l'adresse du compte et demander des fonds au faucet (Google Cloud Web3 ou Alchemy) : 0,05 ETH suffit. Vérifier le solde sur `sepolia.etherscan.io`.
4. **URL RPC.** Créer un compte Alchemy, une application, activer **Ethereum Sepolia**, puis copier l'URL `https://eth-sepolia.g.alchemy.com/v2/…`. Elle doit contenir `eth-sepolia`, pas `eth-mainnet`.
5. **Clé Etherscan.** Créer un compte sur etherscan.io, puis une clé dans « API Keys ». La même clé sert pour tous les réseaux.
6. **Clé privée.** Dans MetaMask : Détails du compte, puis Afficher la clé privée.
7. **Keystore.** Dans un terminal interactif, enregistrer les trois secrets. À la première commande, Hardhat demande de créer un mot de passe du keystore, qui sera redemandé à chaque utilisation :

   ```bash
   npx hardhat keystore set SEPOLIA_PRIVATE_KEY
   npx hardhat keystore set SEPOLIA_RPC_URL
   npx hardhat keystore set ETHERSCAN_API_KEY
   npx hardhat keystore list     # vérifie les noms, jamais les valeurs
   ```

8. **Déploiement.** Dans un terminal interactif (la saisie du mot de passe est impossible sans) :

   ```bash
   npm run deploy:sepolia
   ```

   Hardhat saisit le mot de passe, demande confirmation du réseau, envoie les transactions de déploiement de `StableTest` puis `PaiementEchelonne`, puis soumet le code à Etherscan, Sourcify et Blockscout. L'arbitre est par défaut le compte qui déploie ; on peut en choisir un autre avec le paramètre `arbitre` du module Ignition.
9. **Reporter les adresses** affichées dans ce README.

### Problèmes rencontrés

| Message | Cause | Solution |
|---|---|---|
| `HHE32` : prompt closed | Commande lancée sans terminal interactif | Lancer dans un vrai terminal |
| `HHE28` : Invalid URL value | URL RPC mal enregistrée (sans `https://`, espace parasite…) | `npx hardhat keystore set SEPOLIA_RPC_URL --force` |
| `SocketError: other side closed` | Coupure réseau pendant l'attente d'un reçu | Relancer la même commande : Ignition reprend le déploiement. Ne pas utiliser `--reset` |
| Blockscout `429 Too Many Requests` | Limite de débit de ce service tiers | Sans conséquence si Etherscan a validé |

## Utiliser le contrat depuis MetaMask

Ouvrir le contrat sur Etherscan, onglet **Contract**, puis **Write Contract**, **Connect to Web3** (MetaMask sur Sepolia). Les fonctions de lecture sont dans **Read Contract**.

1. **Créditer.** Le propriétaire de `StableTest` appelle `mint(client, montant)`.
2. **Autoriser.** Le client appelle `approve(adresse PaiementEchelonne, montant)` sur `StableTest`.
3. **Créer le plan.** `creerPlan(marchand, montantTotal, nbEcheances, dateLimite, hashDossier)`. Le marchand doit être une adresse différente de celle du client.
4. **Payer.** `payerEcheance(planId)` à chaque échéance.
5. **Clôturer.** Une fois le plan soldé, `confirmerLivraison(planId)` libère les fonds au marchand.

### Les décimales

`StableTest` a **6 décimales**, comme l'USDT et l'USDC. La blockchain ne gère que des entiers : 1 jeton vaut `1000000` unités. Pour saisir un montant, ajouter six zéros.

| Montant | À saisir |
|---|---|
| 1 jeton | `1000000` |
| 250 jetons | `250000000` |
| 1 000 jetons | `1000000000` |

### Pourquoi `approve`

Un contrat ne peut pas prélever des jetons ERC20 sans accord. `approve` donne au contrat une **autorisation plafonnée** (`allowance`) ; aucun jeton ne bouge à ce moment. Au paiement, le contrat appelle `transferFrom`, qui vérifie l'autorisation, déplace les jetons et la diminue. Cela lie le prélèvement à la logique du plan dans une seule transaction atomique.

L'utilisateur garde le contrôle : `approve(contrat, 0)` révoque l'autorisation, et tout `payerEcheance` suivant échoue avec `ERC20InsufficientAllowance`. Les fonds déjà versés restent en séquestre, et se récupèrent avec `annuler`.

## Sécurité

- `ReentrancyGuard` et mise à jour de l'état **avant** chaque transfert.
- `SafeERC20` pour les transferts de jetons.
- Rôles `AccessControl` : seul l'arbitre tranche et met en pause.
- Erreurs personnalisées (`error`) plutôt que des messages texte.
- Aucune donnée personnelle on-chain : seul un hash (`hashDossier`) est enregistré.
- Secrets dans le keystore Hardhat, jamais dans le dépôt.

## Limites

La blockchain garantit que les règles et l'historique ne sont pas modifiables, pas que les déclarations sont vraies. Le client peut confirmer ou contester de mauvaise foi, et l'arbitre reste un point de confiance (clé à protéger, multisig en production). La pause bloque aussi `trancher` et `confirmerLivraison` : des fonds restent gelés tant que l'arbitre ne réactive pas le contrat.
