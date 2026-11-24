// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title StableTest
/// @notice Faux stablecoin (6 décimales) utilisé uniquement pour les tests et la démo sur Sepolia.
/// @dev `mint` est réservé au propriétaire : ne jamais utiliser en production.
contract StableTest is ERC20, Ownable {
    constructor() ERC20("Stable Test", "STT") Ownable(msg.sender) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
