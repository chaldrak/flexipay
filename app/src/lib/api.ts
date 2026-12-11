/** Profil du compte connecté, tel que renvoyé par l'API. */
export interface Profil {
  adresse: string;
  nomAffichage: string | null;
  email: string | null;
  notificationMail: boolean;
  notificationPush: boolean;
}

export type SaisieProfil = Omit<Profil, "adresse">;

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
    headers: corps === undefined ? undefined : { "content-type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  if (!reponse.ok) {
    const detail = await reponse.json().catch(() => null);
    throw new ErreurApi(reponse.status, detail?.champs ?? []);
  }
  return (reponse.status === 204 ? undefined : await reponse.json()) as T;
}
