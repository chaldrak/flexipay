// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title PaiementEchelonne
/// @notice Paiement en plusieurs échéances avec séquestre : les fonds restent dans le contrat
///         jusqu'à la confirmation de livraison par le client.
/// @dev Aucune donnée personnelle on-chain : `hashDossier` ne contient qu'une empreinte.
contract PaiementEchelonne is AccessControl, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    bytes32 public constant ARBITRE = keccak256("ARBITRE");

    /// @dev Pénalité d'annulation en points de base (500 = 5 %), versée au marchand.
    uint256 public constant PENALITE_BPS = 500;
    uint256 private constant BPS = 10_000;

    enum Etat {
        Actif,
        Solde,
        EnLitige,
        Termine,
        Annule
    }

    struct Plan {
        address client;
        address marchand;
        uint256 montantTotal;
        uint256 montantVerse;
        uint8 nbEcheances;
        uint8 echeancesPayees;
        uint64 dateLimite;
        Etat etat;
        bytes32 hashDossier;
    }

    IERC20 public immutable token;
    uint256 public nbPlans;
    mapping(uint256 => Plan) public plans;

    event PlanCree(
        uint256 indexed planId,
        address indexed client,
        address indexed marchand,
        uint256 montantTotal,
        uint8 nbEcheances,
        uint64 dateLimite,
        bytes32 hashDossier
    );
    event EcheancePayee(uint256 indexed planId, uint8 numero, uint256 montant);
    event PlanSolde(uint256 indexed planId);
    event LivraisonConfirmee(uint256 indexed planId, uint256 montantMarchand);
    event PlanAnnule(uint256 indexed planId, uint256 remboursement, uint256 penalite);
    event LitigeOuvert(uint256 indexed planId, address indexed par);
    event LitigeTranche(uint256 indexed planId, bool enFaveurDuMarchand);

    error PlanInconnu();
    error NonAutorise();
    error EtatInvalide();
    error DateDepassee();
    error MontantInvalide();
    error AdresseInvalide();

    constructor(IERC20 token_, address arbitre) {
        if (address(token_) == address(0) || arbitre == address(0)) revert AdresseInvalide();
        token = token_;
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ARBITRE, arbitre);
    }

    // ------------------------------------------------------------------
    // Actions du client
    // ------------------------------------------------------------------

    function creerPlan(
        address marchand,
        uint256 montantTotal,
        uint8 nbEcheances,
        uint64 dateLimite,
        bytes32 hashDossier
    ) external whenNotPaused returns (uint256 planId) {
        if (marchand == address(0) || marchand == msg.sender) revert AdresseInvalide();
        if (nbEcheances == 0 || montantTotal < nbEcheances) revert MontantInvalide();
        if (dateLimite <= block.timestamp) revert DateDepassee();

        planId = nbPlans++;
        plans[planId] = Plan({
            client: msg.sender,
            marchand: marchand,
            montantTotal: montantTotal,
            montantVerse: 0,
            nbEcheances: nbEcheances,
            echeancesPayees: 0,
            dateLimite: dateLimite,
            etat: Etat.Actif,
            hashDossier: hashDossier
        });

        emit PlanCree(planId, msg.sender, marchand, montantTotal, nbEcheances, dateLimite, hashDossier);
    }

    /// @notice Paie la prochaine échéance. Le client doit avoir fait `approve` sur le token.
    function payerEcheance(uint256 planId) external nonReentrant whenNotPaused {
        Plan storage p = _plan(planId);
        if (msg.sender != p.client) revert NonAutorise();
        if (p.etat != Etat.Actif) revert EtatInvalide();
        if (block.timestamp > p.dateLimite) revert DateDepassee();

        uint256 montant = montantProchaineEcheance(planId);
        p.montantVerse += montant;
        p.echeancesPayees += 1;
        uint8 numero = p.echeancesPayees;

        bool solde = numero == p.nbEcheances;
        if (solde) p.etat = Etat.Solde;

        token.safeTransferFrom(msg.sender, address(this), montant);

        emit EcheancePayee(planId, numero, montant);
        if (solde) emit PlanSolde(planId);
    }

    function confirmerLivraison(uint256 planId) external nonReentrant whenNotPaused {
        Plan storage p = _plan(planId);
        if (msg.sender != p.client) revert NonAutorise();
        if (p.etat != Etat.Solde) revert EtatInvalide();

        p.etat = Etat.Termine;
        token.safeTransfer(p.marchand, p.montantVerse);

        emit LivraisonConfirmee(planId, p.montantVerse);
    }

    /// @notice Annule un plan encore actif. 5 % du montant déjà versé va au marchand.
    function annuler(uint256 planId) external nonReentrant whenNotPaused {
        Plan storage p = _plan(planId);
        if (msg.sender != p.client) revert NonAutorise();
        if (p.etat != Etat.Actif) revert EtatInvalide();

        p.etat = Etat.Annule;
        uint256 penalite = (p.montantVerse * PENALITE_BPS) / BPS;
        uint256 remboursement = p.montantVerse - penalite;

        if (penalite > 0) token.safeTransfer(p.marchand, penalite);
        if (remboursement > 0) token.safeTransfer(p.client, remboursement);

        emit PlanAnnule(planId, remboursement, penalite);
    }

    // ------------------------------------------------------------------
    // Litiges
    // ------------------------------------------------------------------

    function ouvrirLitige(uint256 planId) external whenNotPaused {
        Plan storage p = _plan(planId);
        if (msg.sender != p.client && msg.sender != p.marchand) revert NonAutorise();
        if (p.etat != Etat.Solde) revert EtatInvalide();

        p.etat = Etat.EnLitige;
        emit LitigeOuvert(planId, msg.sender);
    }

    /// @notice Tranche un litige. Marchand gagnant : il reçoit tout. Sinon : client remboursé sans pénalité.
    function trancher(uint256 planId, bool enFaveurDuMarchand)
        external
        nonReentrant
        whenNotPaused
        onlyRole(ARBITRE)
    {
        Plan storage p = _plan(planId);
        if (p.etat != Etat.EnLitige) revert EtatInvalide();

        if (enFaveurDuMarchand) {
            p.etat = Etat.Termine;
            token.safeTransfer(p.marchand, p.montantVerse);
        } else {
            p.etat = Etat.Annule;
            token.safeTransfer(p.client, p.montantVerse);
        }

        emit LitigeTranche(planId, enFaveurDuMarchand);
    }

    // ------------------------------------------------------------------
    // Urgence
    // ------------------------------------------------------------------

    function pause() external onlyRole(ARBITRE) {
        _pause();
    }

    function unpause() external onlyRole(ARBITRE) {
        _unpause();
    }

    // ------------------------------------------------------------------
    // Lecture
    // ------------------------------------------------------------------

    /// @notice Montant de la prochaine échéance. La dernière absorbe le reste de la division entière.
    function montantProchaineEcheance(uint256 planId) public view returns (uint256) {
        Plan storage p = _plan(planId);
        if (p.echeancesPayees + 1 == p.nbEcheances) {
            return p.montantTotal - p.montantVerse;
        }
        return p.montantTotal / p.nbEcheances;
    }

    function _plan(uint256 planId) private view returns (Plan storage) {
        if (planId >= nbPlans) revert PlanInconnu();
        return plans[planId];
    }
}
