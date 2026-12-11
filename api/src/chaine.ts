import { createPublicClient, http } from "viem";
import { sepolia } from "viem/chains";
import { paiementEchelonneAbi, paiementEchelonneAddress } from "./contracts/PaiementEchelonne.ts";
import { estSuivi, type EvenementChaine, type Source } from "./indexeur.ts";

/** Lit les événements du contrat sur Sepolia. */
export function creerSource(url: string): Source {
  const client = createPublicClient({ chain: sepolia, transport: http(url) });

  return {
    dernierBloc: () => client.getBlockNumber({ cacheTime: 0 }),

    async evenements(de, a) {
      const journaux = await client.getContractEvents({
        address: paiementEchelonneAddress,
        abi: paiementEchelonneAbi,
        fromBlock: de,
        toBlock: a,
        strict: true,
      });

      const dates = new Map<bigint, Date>();
      const resultat: EvenementChaine[] = [];
      for (const j of journaux) {
        // Pause et changements de rôle ne concernent aucun plan.
        if (!estSuivi(j.eventName)) continue;
        let horodatage = dates.get(j.blockNumber);
        if (!horodatage) {
          const bloc = await client.getBlock({ blockNumber: j.blockNumber });
          horodatage = new Date(Number(bloc.timestamp) * 1000);
          dates.set(j.blockNumber, horodatage);
        }
        resultat.push({
          nom: j.eventName,
          args: j.args,
          bloc: j.blockNumber,
          transaction: j.transactionHash,
          indexJournal: j.logIndex,
          horodatage,
        } as EvenementChaine);
      }
      return resultat;
    },
  };
}
