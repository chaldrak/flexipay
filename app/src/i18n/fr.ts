/** Tous les textes de l'interface, regroupés ici pour ajouter une langue plus tard. */
export const fr = {
  app: {
    nom: "FlexiPay",
    slogan: "Payez en plusieurs fois, avec une preuve vérifiable.",
  },
  connexion: {
    titre: "Connectez votre portefeuille",
    description:
      "FlexiPay garde vos versements en séquestre sur la blockchain. Connectez MetaMask pour voir et gérer vos plans.",
    bouton: "Connecter MetaMask",
    enCours: "Connexion en cours…",
    deconnecter: "Déconnecter",
    aucunWallet: "Aucun portefeuille détecté. Installez l'extension MetaMask, puis rechargez la page.",
    refusee: "Connexion refusée dans MetaMask.",
    echec: "La connexion a échoué. Réessayez.",
  },
  reseau: {
    nom: "Sepolia",
    mauvais: "Mauvais réseau",
    mauvaisDescription:
      "FlexiPay fonctionne sur le réseau de test Sepolia. Passez sur Sepolia pour continuer.",
    changer: "Passer sur Sepolia",
    changementEnCours: "Changement en cours…",
    changementRefuse: "Changement de réseau refusé dans MetaMask.",
  },
  compte: {
    titre: "Votre compte",
    adresse: "Adresse",
    soldeJeton: "Solde STT",
    soldeJetonAide: "Jeton de test utilisé pour les paiements.",
    soldeEth: "Solde Sepolia ETH",
    soldeEthAide: "Sert à payer les frais de transaction (gas).",
    chargement: "Chargement…",
    indisponible: "Indisponible",
    copier: "Copier l'adresse",
    copie: "Adresse copiée",
  },
  prochainement: {
    titre: "Prochaine étape",
    description: "Vos plans de paiement apparaîtront ici dès le prochain jalon.",
  },
} as const;
