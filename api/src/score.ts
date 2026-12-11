export interface PlanNote {
  etat: "Actif" | "Solde" | "EnLitige" | "Termine" | "Annule";
  nbEcheances: number;
  echeancesPayees: number;
  /** Timestamp Unix en secondes. */
  dateLimite: bigint;
}

/**
 * Fiabilité d'un client : part de ses plans terminés qu'il a payés en entier.
 *
 * - réussi : toutes les échéances payées, quelle que soit l'issue d'un éventuel litige ;
 * - annulé : le client a abandonné en cours de route ;
 * - expiré : la date limite est passée sans que tout soit payé ;
 * - en cours : ne compte pas encore.
 *
 * `score` vaut `null` sans aucun plan terminé : l'absence d'historique n'est pas une mauvaise note.
 */
export function calculerScore(plans: PlanNote[], maintenantSecondes: bigint) {
  let reussis = 0;
  let annules = 0;
  let expires = 0;
  let enCours = 0;
  for (const p of plans) {
    if (p.echeancesPayees === p.nbEcheances) reussis++;
    else if (p.etat === "Annule") annules++;
    else if (maintenantSecondes > p.dateLimite) expires++;
    else enCours++;
  }
  const juges = reussis + annules + expires;
  const score = juges === 0 ? null : Math.round((reussis * 100) / juges);
  return { score, reussis, annules, expires, enCours };
}
