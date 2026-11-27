# FlexiPay : plan de l'application (front, Capacitor, backend)

Ce plan couvre les trois premières parties de l'application : **1. Front React + Vite**, **2. Capacitor**, **3. Backend Fastify + PostgreSQL**. Le mobile money et le relayer (sans wallet) sont hors périmètre : ils changent le contrat et viendront après.

## 0. Point de départ et décisions

**Acquis :** deux contrats déployés et vérifiés sur Sepolia (`StableTest`, `PaiementEchelonne`), 22 tests, couverture 100 %. L'application consomme ces contrats tels quels.

**Principe directeur.** La chaîne reste la **source de vérité** pour les fonds et les états des plans. La base de données ne stocke que ce que la chaîne ne doit pas contenir ou ne sait pas faire : identités, dossiers, notifications, historique indexé, score. Si la base et la chaîne divergent, la chaîne a raison.

| Décision | Choix proposé | Pourquoi |
|---|---|---|
| Structure du dépôt | Dossiers `app/` et `api/` à côté du projet Hardhat de la racine. Pas de Turborepo pour l'instant. | Le contrat reste à la racine (exigence du TP). Un outil de monorepo n'apporte rien tant que `app` et `api` ne partagent pas de code. |
| Partage de l'ABI et des adresses | Script `npm run sync-abi` qui copie l'ABI et l'adresse vers `app/src/contracts/` et `api/src/contracts/`. | Évite de dupliquer à la main, sans workspace. |
| Réseau | Sepolia (les contrats déployés) | Imposé par le TP. |
| Authentification | **SIWE** (Sign-In with Ethereum) : l'utilisateur signe un message avec son wallet. | Pas de mot de passe, cohérent avec un produit basé sur des adresses. |
| Source des listes de plans | Front : lecture des événements du contrat au départ. Backend : indexeur ensuite. | Le front peut fonctionner **sans backend**, ce qui débloque la démo et le bonus du TP. |

**Limite à connaître.** Le contrat n'a pas de fonction « lister les plans d'un client ». Les plans se retrouvent par les événements `PlanCree`, dont `client` et `marchand` sont indexés, donc filtrables.

### Décisions validées

| Sujet | Décision |
|---|---|
| Notifications | **E-mail et push** |
| Mobile | **Android seulement** pour démarrer (pas d'iOS) |
| Authentification | **SIWE seul**, pas de compte e-mail et mot de passe |

L'e-mail sert donc **uniquement aux notifications** : il est saisi dans le profil après la connexion du wallet, et ne sert jamais à se connecter.

### Direction artistique

L'interface reprend l'univers visuel du site de MetaMask : fond violet profond, accents orange, aplats lavande, typographie sans empattement géométrique et sobre. Valeurs relevées sur la capture de référence :

| Jeton | Valeur | Usage |
|---|---|---|
| `--fond` | `#360853` | Fond de l'application |
| `--lavande` | `#E1A9FF` | Surfaces claires, sélecteurs, cartes en relief |
| `--orange` | `#FF5C16` | Action principale, éléments actifs |
| `--orange-clair` | `#FF8D5D` | Survol, accents secondaires, texte d'accent sur fond violet |
| `--orange-fonce` | `#E34807` | État pressé |
| `--brun` | `#661800` | Ombres et détails sombres |
| `--texte` | `#FFFFFF` | Texte sur fond violet |

**Contrastes mesurés (WCAG, 4,5 pour le texte courant, 3 pour le grand texte) :**

| Association | Ratio | Verdict |
|---|---|---|
| Blanc sur violet | 15,95 | Excellent |
| Lavande sur violet, ou violet sur lavande | 8,60 | Excellent |
| Orange clair sur violet | 7,00 | Bon |
| Orange sur violet, ou **violet sur orange** | 5,16 | Correct |
| Blanc sur orange | 3,09 | **Insuffisant pour le texte courant** |
| Blanc sur orange foncé | 4,04 | Limite |

**Règle qui en découle :** le texte d'un bouton orange est **violet foncé** (`#360853`), jamais blanc. Le blanc sur orange n'est acceptable que pour du texte très grand.

**Typographie :** la police exacte du site n'est pas identifiable avec certitude depuis une capture. **Inter** (Google Fonts, gratuite) est la plus proche visuellement. À confirmer par l'inspection du site, sinon on garde Inter.

**À ne pas reprendre : le logo et le nom.** Le renard et la marque MetaMask lui appartiennent. Les utiliser dans FlexiPay ferait croire à une application officielle MetaMask, ce qui est à la fois trompeur et un risque de marque pour une application qui fait signer des transactions. FlexiPay garde **son propre logo** (le pictogramme de sa présentation, à recolorer dans cette palette).

**À prévoir : les états.** La capture ne donne ni couleur de succès ni d'erreur. Elles sont à choisir dans la même famille de saturation (un vert et un rouge distincts de l'orange, avec un ratio d'au moins 4,5 sur fond violet), et à ne jamais porter seules : toujours un libellé ou une icône en plus.

**Sur le thème :** l'application est conçue d'abord en thème sombre violet. Un thème clair est hors périmètre du MVP.

## 1. Front React + Vite

### Stack

React 18, TypeScript, Vite, Tailwind CSS, **wagmi + viem** (connexion de wallet, lecture et écriture des contrats), TanStack Query (cache des lectures), React Router.

### Écrans

| Écran | Contenu |
|---|---|
| Connexion | Bouton « Connecter le wallet » (MetaMask), détection du mauvais réseau avec invitation à passer sur Sepolia |
| Mes plans | Liste des plans du compte connecté (client et marchand), état, progression des versements (barre) |
| Détail d'un plan | Montant, échéances payées et restantes, date limite, prochaine échéance, actions possibles selon l'état et le rôle |
| Nouveau plan | Formulaire : marchand, montant total, nombre d'échéances, date limite, description du dossier (hachée) |
| Paiement | Étapes `approve` puis `payerEcheance`, avec suivi de chaque transaction |
| Arbitrage | Vue réservée au rôle `ARBITRE` : litiges en cours, `trancher`, pause |
| Vérification publique | Page lisible sans wallet : on saisit un identifiant de plan et on voit l'état et l'historique |

### Points techniques à traiter

1. **Gestion d'`approve`.** Lire `allowance` ; si elle est inférieure à `montantProchaineEcheance`, proposer `approve` avant `payerEcheance`. Proposer le montant exact, pas un montant illimité.
2. **Décimales.** Convertir entre jetons et unités à 6 décimales avec `parseUnits` et `formatUnits`, jamais à la main.
3. **États de transaction.** Signature en attente, envoi, confirmation, échec. Traduire les erreurs personnalisées du contrat (`NonAutorise`, `EtatInvalide`, `DateDepassee`, `ERC20InsufficientAllowance`…) en messages français.
4. **Lecture sans backend.** Lire le compteur public `nbPlans`, puis les plans `0` à `nbPlans - 1` en **une seule requête groupée** (multicall), et filtrer côté client ceux où l'on est client ou marchand. Choix retenu à la place des événements `PlanCree` : les RPC gratuits limitent la plage de `eth_getLogs` (jusqu'à 10 blocs chez certains fournisseurs), ce qui rend la lecture des événements fragile. Limite : le coût grandit avec le nombre total de plans, d'où un plafond de 500 plans récents ; l'indexeur du backend (jalon 3.2) lèvera cette limite.
5. **Clé RPC.** Une clé Alchemy dans le front est visible par tout le monde. Utiliser une clé **restreinte par domaine** dans Alchemy, ou passer par le backend plus tard. Ne jamais y mettre une clé privée.
6. **Hash du dossier.** Définir un format de sérialisation déterministe (JSON trié, `keccak256`), car le même dossier doit toujours donner le même hash.
7. **Langue.** Interface en français dès le départ, avec les textes regroupés dans un seul module pour ajouter une langue plus tard.

### Jalons

| Jalon | Résultat vérifiable |
|---|---|
| 1.1 Projet Vite, wagmi, connexion MetaMask, vérification du réseau | Le compte et le solde STT s'affichent |
| 1.2 Lecture : liste des plans et détail | Les plans créés pendant la démo apparaissent |
| 1.3 Création de plan et paiement avec `approve` | Un plan complet se joue depuis l'interface |
| 1.4 Confirmation, annulation, litige, arbitrage | Tous les états du contrat sont atteignables |
| 1.5 Page de vérification publique, messages d'erreur, tests de composants | Le bonus « page web avec barre de progression » du TP est couvert |

## 2. Capacitor

### Objectif

Emballer l'application React en application mobile (**Android d'abord**) sans la réécrire.

### Étapes

1. Installer Capacitor dans `app/`, configurer `capacitor.config.ts` (nom, identifiant d'application, dossier `dist`).
2. `npx cap add android`, puis cycle `build`, `cap sync`, `cap open android`.
3. **Connexion du wallet.** `window.ethereum` n'existe pas dans la WebView : MetaMask n'y est pas injecté. Utiliser **WalletConnect** (via wagmi), qui ouvre MetaMask Mobile par lien profond et récupère la signature.
4. Configurer les **liens profonds** (retour vers l'application après signature).
5. **Notifications push** : plugin `@capacitor/push-notifications`, projet Firebase, fichier `google-services.json` côté Android, demande de permission (obligatoire sur Android 13 et plus), envoi du jeton FCM au backend après connexion, affichage d'une notification qui ouvre le plan concerné.
6. Adaptations mobiles : zones sûres (encoche, barre système), clavier, navigation, retour arrière Android.
7. Tests sur un vrai téléphone, pas seulement sur l'émulateur : la connexion WalletConnect et MetaMask Mobile s'y comportent différemment.

### Points d'attention

- **iOS** est écarté pour l'instant (décision validée) : il demande un Mac et un compte développeur Apple payant. Le code reste portable, rien ne l'interdit plus tard.
- La **version web reste la référence** : le mobile n'ajoute que la connexion WalletConnect et les adaptations d'interface.
- Une application qui fait signer des transactions doit afficher **clairement ce que l'utilisateur signe** (montant, destinataire).

### Jalons

| Jalon | Résultat vérifiable |
|---|---|
| 2.1 L'application s'ouvre dans un émulateur Android | Les écrans de lecture fonctionnent |
| 2.2 Connexion via WalletConnect et MetaMask Mobile | Le compte est reconnu depuis le téléphone |
| 2.3 Un paiement complet depuis le téléphone | `approve` et `payerEcheance` signés sur mobile |
| 2.4 APK de test installable | Fichier distribuable pour la démo |
| 2.5 Notification push reçue sur le téléphone (après le jalon 3.4) | Un rappel d'échéance ouvre le bon plan |

## 3. Backend Fastify + PostgreSQL

### Rôle

| Fonction | Détail |
|---|---|
| **Indexeur** | Écoute les événements du contrat et les copie en base : liste des plans rapide, historique, pas de relecture de la chaîne à chaque affichage. |
| **Données hors chaîne** | Profils, dossier détaillé d'un plan (dont le hash est on-chain), notifications. |
| **Notifications et rappels** | Rappel avant chaque échéance, confirmation de paiement, alerte de date limite. Deux canaux : **e-mail** (fournisseur d'envoi transactionnel, ou SMTP) et **push** Android via Firebase Cloud Messaging (`firebase-admin`). Chaque utilisateur choisit ses canaux. |
| **Score de fiabilité** | Calculé à partir des événements indexés (échéances payées à temps, plans soldés, annulations). |
| **Authentification** | SIWE : le backend émet un message, le wallet le signe, le backend vérifie et ouvre une session. |

### Stack

Fastify + TypeScript, **Prisma + PostgreSQL**, viem (lecture de la chaîne), Zod (validation), better-auth ou sessions maison pour SIWE, **BullMQ + Redis** pour les rappels (peut attendre le jalon 3.4), Vitest (tests).

### Modèle de données (esquisse)

| Table | Champs principaux |
|---|---|
| `User` | adresse, nom d'affichage, e-mail (notifications uniquement), préférences de canaux, créé le |
| `PushToken` | utilisateur, jeton FCM de l'appareil, plateforme (`android`), dernière utilisation |
| `Plan` | `chainId`, `planId`, client, marchand, `montantTotal`, `montantVerse`, `nbEcheances`, `echeancesPayees`, `dateLimite`, `etat`, `hashDossier` |
| `Echeance` | plan, numéro, montant, date de paiement, hash de transaction |
| `Dossier` | plan, contenu JSON (hors chaîne), hash calculé |
| `Evenement` | hash de transaction, index du journal, bloc, nom, données brutes (clé unique : transaction + index) |
| `Notification` | utilisateur, type, statut, planifiée pour, envoyée le |
| `IndexerState` | dernier bloc traité par contrat |

### L'indexeur : le point délicat

- Lire les journaux par blocs, à partir du dernier bloc enregistré.
- **Idempotence :** la clé unique transaction + index de journal empêche les doublons après un redémarrage.
- **Réorganisations :** ne traiter que les blocs ayant quelques confirmations.
- **Rattrapage** au démarrage, puis écoute continue.
- La base peut toujours être reconstruite depuis la chaîne.

### Endpoints (esquisse)

| Méthode et chemin | Rôle |
|---|---|
| `POST /auth/nonce`, `POST /auth/verify` | SIWE |
| `GET /plans?role=client\|marchand` | Plans de l'utilisateur connecté |
| `GET /plans/:id` | Détail, échéances, événements |
| `POST /plans/:id/dossier` | Enregistre le dossier ; le backend recalcule le hash et le compare à celui du contrat |
| `GET /verify/:id` | Vérification publique, sans authentification |
| `GET /score/:adresse` | Score de fiabilité |
| `GET /health` | État du service et retard de l'indexeur |

### Jalons

| Jalon | Résultat vérifiable |
|---|---|
| 3.1 Projet Fastify, Prisma, PostgreSQL, `docker-compose` de développement | `GET /health` répond |
| 3.2 Indexeur des événements sur Sepolia | Les plans de la démo apparaissent en base |
| 3.3 API de lecture et authentification SIWE | Le front lit ses plans via l'API |
| 3.4 Notifications e-mail et push (BullMQ + Redis, Firebase) | Un rappel est envoyé par e-mail et en push avant une échéance |
| 3.5 Score de fiabilité et tests | Calcul vérifié sur des cas connus |

## Ordre et dépendances

```
1.1 → 1.2 → 1.3 → 1.4 → 1.5      Front seul (sans backend)
              │
              ├→ 2.1 → 2.2 → 2.3 → 2.4     Capacitor (après 1.3)
              │
              └→ 3.1 → 3.2 → 3.3 → 3.4 → 3.5   Backend, puis le front passe de la lecture directe à l'API
```

**Chemin recommandé :** 1.1 à 1.5 d'abord (cela couvre aussi le bonus du TP), puis 3.1 à 3.3 pour brancher l'indexeur, puis Capacitor, qui est le plus sensible aux appareils réels.

## Risques

| Risque | Parade |
|---|---|
| Connexion wallet en WebView | Prévoir WalletConnect dès le départ ; tester tôt sur un téléphone |
| Limites de débit du RPC gratuit | Mettre en cache les lectures (TanStack Query), indexer côté backend |
| Divergence entre base et chaîne | Idempotence, rattrapage, reconstruction possible depuis la chaîne |
| Hash de dossier non reproductible | Sérialisation canonique définie et testée dès le jalon 1.3 |
| Perte de temps sur l'interface | Mobile-first et composants simples ; pas de design système avant le MVP |

## Questions encore ouvertes

1. **Hébergement** : VPS avec Docker Compose, ou service managé ? (Pas bloquant avant le jalon 3.5.)
2. **Interface en français uniquement** pour le MVP ? (Hypothèse retenue : oui.)
3. **Fournisseur d'e-mail** : service transactionnel (Resend, Brevo…) ou SMTP existant ? (À décider au jalon 3.4.)
4. **Police** : confirmer Inter, ou identifier celle du site de référence.
5. **Logo de FlexiPay** : reprendre le pictogramme de la présentation, recoloré dans la palette violet et orange ?
