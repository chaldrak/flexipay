# FlexiPay : script de la démo (10 minutes)

## Préparation (la veille)

**Trois comptes MetaMask sur Sepolia**, renommés pour les reconnaître :

| Compte | Rôle | À prévoir |
|---|---|---|
| Déployeur (`0xf766903abA505fc3D4f84f929694733A0945ab42`) | Arbitre | ETH de test |
| Client | Paie | ETH de test et au moins 300 STT |
| Marchand | Est payé | Un peu d'ETH de test |

Pour créditer le client : sur Etherscan, contrat [`StableTest`](https://sepolia.etherscan.io/address/0x49F363A1DAe06221b71D34aa4d789b0F8e287E29#writeContract), avec le compte déployeur, `mint(adresseClient, 1000000000)` (1 000 STT).

**Deux plans créés à l'avance**, de 100 STT en 2 échéances :

- **Plan A** : les deux échéances payées (état « Soldé »), litige ouvert. Il sert à montrer l'arbitrage.
- **Plan B** : une échéance payée. C'est le secours si une transaction traîne.

**Onglets ouverts :**

- l'application (`cd app && pnpm dev`) ;
- [`PaiementEchelonne` sur Etherscan](https://sepolia.etherscan.io/address/0x4216C14a4b963Ae40b27D288aeD0f660D3fd5704#writeContract) ;
- la page `/verifier` de l'application.

## Déroulé

| Temps | Compte | Action | À dire |
|---|---|---|---|
| 0:00 – 1:00 | — | Présenter le problème | « Le client paie en plusieurs fois, l'argent reste bloqué dans le contrat jusqu'à la livraison. Personne, pas même nous, ne peut le détourner. » |
| 1:00 – 2:00 | Client | Créer un plan : adresse du marchand, 100 STT, 2 échéances, description « Facture scolarité » | « Seule l'empreinte du dossier va sur la blockchain, aucune donnée personnelle. » |
| 2:00 – 3:30 | Client | Payer l'échéance 1 (`approve` puis paiement) | « J'autorise le montant exact, puis le contrat le prélève. » |
| 3:30 – 4:30 | Client | Payer l'échéance 2 : le plan passe à « Soldé » | « Tout est payé, mais le marchand n'a encore rien reçu. » |
| 4:30 – 6:00 | Marchand | **Cas refusé** : sur Etherscan, *Write Contract*, `confirmerLivraison(numéro du plan)` | « Le marchand tente de se payer lui-même : le contrat refuse (`NonAutorise`). » |
| 6:00 – 7:00 | Client | Confirmer la livraison, montrer le solde du marchand | « C'est le client qui libère les fonds. » |
| 7:00 – 8:30 | Arbitre | Page Arbitrage, plan A, donner raison au client | « En cas de litige, l'arbitre choisit entre deux issues. Il ne peut pas envoyer l'argent ailleurs. » |
| 8:30 – 9:30 | Aucun | `/verifier/<numéro>`, ressaisir le dossier : l'empreinte correspond | « N'importe qui peut vérifier, sans wallet et sans nous faire confiance. » |
| 9:30 – 10:00 | — | Conclure avec les limites | « La blockchain garantit que les règles sont respectées, pas que les déclarations sont vraies. L'arbitre reste un point de confiance. » |

Le cas refusé passe par Etherscan parce que l'application n'affiche pas au marchand les boutons du client. Cela montre que la protection est dans le contrat, pas seulement dans l'interface.

## La question qui sera posée

**« Qu'est-ce que votre contrat fait que PostgreSQL avec des logs ne fait pas ? »**

> « Avec PostgreSQL, vous devez nous faire confiance : un administrateur peut modifier un solde ou effacer un log. Ici, l'argent est détenu par le contrat, qui ne le déplace que selon des règles publiques. Ni nous ni le marchand ne pouvons les contourner, et chacun peut le vérifier sur Etherscan. »

## Pièges à éviter

- **Attente des confirmations** (souvent 15 à 30 secondes) : parler pendant ce temps. Si ça bloque, passer au plan B.
- **Changement de compte** : vérifier après chaque bascule que l'application affiche le bon.
- **Dossier** : copier la description dans un fichier texte, elle doit être identique au caractère près.
- **RPC public lent** : renseigner une URL Alchemy dans `app/.env`.

## Avant le jour J

- [ ] Les trois comptes ont de l'ETH de test, le client a ses STT
- [ ] Les plans A et B sont créés, leurs numéros notés
- [ ] Une répétition complète, chronomètre en main
- [ ] La façon dont Etherscan affiche le refus est connue
- [ ] Une vidéo de la démo est enregistrée, au cas où le réseau tombe
