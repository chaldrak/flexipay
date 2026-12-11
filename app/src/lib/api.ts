/** Profil du compte connecté, tel que renvoyé par l'API. */
export interface Profil {
  adresse: string;
  nomAffichage: string | null;
  email: string | null;
  emailVerifie: boolean;
  notificationMail: boolean;
  notificationPush: boolean;
}

export type SaisieProfil = Omit<Profil, "adresse" | "emailVerifie">;

export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    readonly champs: string[] = [],
  ) {
    super(`Erreur API ${statut}`);
  }
}

export async function appelerApi<T>(methode: "GET" | "POST" | "PUT", chemin: string, corps?: unknown): Promise<T> {
  const reponse = await fetch(`/api${chemin}`, {
    method: methode,
    // Une API bloquée ne doit pas bloquer l'application : elle sait lire la blockchain seule.
    signal: AbortSignal.timeout(5000),
    headers: corps === undefined ? undefined : { "content-type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  if (!reponse.ok) {
    const detail = await reponse.json().catch(() => null);
    throw new ErreurApi(reponse.status, detail?.champs ?? []);
  }
  return (reponse.status === 204 ? undefined : await reponse.json()) as T;
}

/** Ce que l'indexeur sait des plans du compte connecté. */
export interface PlansIndexes {
  /** Tous les plans d'identifiant inférieur ont été indexés. */
  nbPlansIndexes: string;
  plans: { id: string }[];
}

/** Fiabilité d'un client. `score` vaut `null` sans historique. */
export interface Score {
  score: number | null;
  reussis: number;
  annules: number;
  expires: number;
}
