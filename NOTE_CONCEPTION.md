# FlexiPay : note de conception (Projet 1, paiement échelonné avec séquestre)

**Auteur :** Chaldrak DOKPA · **Stack :** Hardhat 3, OpenZeppelin 5, MetaMask, Sepolia

## 1. Principe

Un **client** règle un achat ou un service (scolarité, équipement, soins) en plusieurs échéances. Le contrat `PaiementEchelonne` **garde les fonds en séquestre** pendant toute la durée du plan. Il ne les libère au **marchand** (école, commerce) qu'après la confirmation de la livraison par le client. Le paiement se fait en stablecoin de test (`StableTest.sol`, un ERC20 OpenZeppelin avec `mint` réservé au propriétaire), afin que le montant d'une échéance ne varie pas.

FlexiPay ne prête rien : le marchand accepte d'être payé en tranches, et l'argent est déjà bloqué dans le contrat avant la livraison.

## 2. Pourquoi pas une base de données ?

Une base de données classique, même avec des logs, ne garantit pas trois choses que le contrat garantit :

1. **Le séquestre est exécuté par le code, pas par la confiance.** Les fonds sont bloqués dans le contrat. Ni FlexiPay, ni le marchand, ni un administrateur ne peut les déplacer en dehors des transitions prévues. Avec PostgreSQL, il faut croire que l'opérateur ne modifie pas les soldes.
2. **Les règles et l'historique ne sont pas réécrivables.** Un administrateur de base peut modifier une ligne ou un log sans laisser de trace. Les événements du contrat sont publics, horodatés et vérifiables par un tiers (client, marchand, juge) sur Etherscan, sans demander d'accès à FlexiPay.
3. **La séparation des pouvoirs est vérifiable.** L'arbitre peut trancher un litige, mais il ne peut ni créer un plan, ni payer à la place du client, ni retirer des fonds librement.

**Limites reconnues.** La blockchain garantit que la donnée n'est pas modifiée, pas qu'elle est vraie. Le marchand peut déclarer une livraison fictive, et le client peut confirmer ou contester de mauvaise foi : c'est le rôle de l'arbitre, qui reste un point de confiance. Un arbitre malveillant ou une clé volée est un risque réel, qui justifie `Pausable` et, en production, un multisig. Enfin, la plateforme ne rend pas le paiement mobile money lui-même vérifiable. Cette note ne couvre que le paiement en stablecoin.

## 3. Rôles (AccessControl et adresses du plan)

| Rôle | Droits |
|---|---|
| **Client** (adresse du plan) | `creerPlan`, `payerEcheance`, `confirmerLivraison`, `annuler`, `ouvrirLitige` |
| **Marchand** (adresse du plan) | Reçoit les fonds à la clôture, `ouvrirLitige` |
| **Arbitre** (`ARBITRE_ROLE`, la plateforme) | `trancher`, `pause` / `unpause` |

Seul le client du plan peut payer ou confirmer. Un tiers qui appelle ces fonctions est refusé (`NonAutorise`).

## 4. États et transitions

`Actif → Solde → Termine` est le chemin nominal. Les autres transitions sont : `Actif → Annule` (annulation), `Solde → EnLitige` (litige) et `EnLitige → Termine` ou `Annule` (arbitrage).

| Départ | Action | Qui | Arrivée |
|---|---|---|---|
| (aucun) | `creerPlan` | Client | Actif |
| Actif | `payerEcheance` (dernière) | Client | Solde |
| Solde | `confirmerLivraison` | Client | Termine, fonds au marchand |
| Actif | `annuler` | Client | Annule, remboursement moins pénalité |
| Solde | `ouvrirLitige` | Client ou marchand | EnLitige |
| EnLitige | `trancher` | Arbitre | Termine ou Annule |

Chaque fonction vérifie l'état de départ : une étape ne peut ni être sautée, ni revenir en arrière. Chaque transition émet un événement (`PlanCree`, `EcheancePayee`, `PlanSolde`, `LivraisonConfirmee`, `PlanAnnule`, `LitigeOuvert`, `LitigeTranche`). Ces événements alimentent l'historique de fiabilité de FlexiPay, calculé hors chaîne.

## 5. Règles métier choisies

| Question | Décision | Justification |
|---|---|---|
| **Pénalité d'annulation** | 5 % du montant déjà versé, **versée au marchand**. Le reste est remboursé au client. | Le marchand a réservé son produit ou sa place. Le plafond de 5 % évite qu'une annulation soit confisquatoire. |
| **Date limite dépassée** | `payerEcheance` est refusé après `dateLimite`. Le plan reste `Actif` et le client peut encore **annuler** avec la pénalité. | Pas de fonds bloqués indéfiniment. Aucune exécution automatique, car un contrat ne se déclenche pas seul dans le temps. |
| **Plusieurs échéances d'un coup** | **Oui**, par appels successifs à `payerEcheance`. Le plan est soldé dès que `echeancesPayees == nbEcheances`. | Souple pour le client, sans fonction supplémentaire. Le calcul reste identique. |
| **Montant non divisible** | Chaque échéance vaut `montantTotal / nbEcheances` (division entière). **La dernière échéance absorbe le reste.** | Le total versé est toujours exactement `montantTotal`, sans perte d'arrondi. |
| **Litige** | Ouvert seulement depuis `Solde`. L'arbitre tranche : en faveur du marchand, il reçoit le total (`Termine`) ; sinon, le client est remboursé **sans pénalité** (`Annule`). | Avant le solde, le client a déjà `annuler`. Le litige ne porte que sur la livraison. |
| **Urgence** | `Pausable` : en pause, `creerPlan`, `payerEcheance` et `annuler` sont bloqués. | Réponse à un bug ou à une clé compromise. |

## 6. Ce qui est on-chain et off-chain

- **On-chain :** adresses client et marchand, montants, nombre d'échéances, échéances payées, date limite, état, et `hashDossier` (empreinte `keccak256` du contrat commercial, du bon de commande ou de la facture). Les événements.
- **Off-chain :** noms, numéros de téléphone, pièces justificatives, notifications, tableaux de bord et score de fiabilité (calculé à partir des événements). Rien de personnel n'est publié : le hash ne permet pas de retrouver le document sans l'original.

## 7. Sécurité

- `ReentrancyGuard` sur toutes les fonctions qui déplacent des fonds, avec le schéma *checks-effects-interactions* : l'état est mis à jour **avant** le transfert.
- `SafeERC20` (`safeTransferFrom`, `safeTransfer`). Le client doit d'abord faire `approve` sur le stablecoin.
- Erreurs personnalisées (`error NonAutorise()`, `error EtatInvalide()`, `error DateDepassee()`, `error MontantInvalide()`), moins coûteuses en gas que des messages texte.
- Aucun secret dans le code : le keystore Hardhat (`npx hardhat keystore set …`) stocke l'URL RPC, la clé privée et la clé Etherscan.

## 8. Plan de tests (au moins 10)

Parcours complet jusqu'à la clôture ; marchand sans accès aux fonds avant confirmation ; tiers refusé pour `payerEcheance` et `confirmerLivraison` ; annulation avec la bonne pénalité ; paiement refusé après la date limite (`time.increase`) ; arbitre seul à trancher ; blocage en pause ; reste de division absorbé par la dernière échéance ; litige tranché dans les deux sens ; étapes impossibles à sauter (`confirmerLivraison` depuis `Actif`) ; événements émis à chaque transition ; double clôture refusée.

## 9. Déploiement

Contrats `StableTest` et `PaiementEchelonne` déployés avec Hardhat Ignition sur **Sepolia**, vérifiés sur Etherscan (`--verify`). Démo depuis MetaMask : le scénario nominal, puis un cas refusé (par exemple un paiement par un tiers).
