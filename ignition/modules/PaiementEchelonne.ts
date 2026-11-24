import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("PaiementEchelonneModule", (m) => {
  // Par défaut, le compte déployeur est aussi l'arbitre (à changer pour la production).
  const arbitre = m.getParameter("arbitre", m.getAccount(0));

  const token = m.contract("StableTest");
  const paiement = m.contract("PaiementEchelonne", [token, arbitre]);

  return { token, paiement };
});
