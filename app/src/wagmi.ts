import { createConfig, http } from "wagmi";
import { sepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

/** Réseau de l'application : Sepolia, là où les contrats sont déployés. */
export const CHAIN = sepolia;

export const config = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: {
    // Sans URL, viem utilise le RPC public de Sepolia (lent et limité en débit).
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
