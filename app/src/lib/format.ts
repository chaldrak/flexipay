import { formatEther, formatUnits } from "viem";

/** `0xf766…5ab42` : début et fin d'une adresse. */
export function raccourcirAdresse(adresse: string): string {
  return `${adresse.slice(0, 6)}…${adresse.slice(-4)}`;
}

/** Nombre au format français, avec au plus `max` décimales. */
function nombre(valeur: string, max: number): string {
  return Number(valeur).toLocaleString("fr-FR", { maximumFractionDigits: max });
}

/** Unités du jeton (6 décimales) vers un texte lisible : 250000000n -> « 250 ». */
export function formaterJeton(unites: bigint): string {
  return nombre(formatUnits(unites, 6), 6);
}

/** Timestamp Unix (secondes) vers « 26 décembre 2026 ». */
export function formaterDate(secondes: bigint): string {
  return new Date(Number(secondes) * 1000).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Wei vers un texte lisible, avec 4 décimales au plus. */
export function formaterEth(wei: bigint): string {
  return nombre(formatEther(wei), 4);
}
