import { enHtml, enTexte } from "./gabarit-email.ts";

export interface Message {
  a: string;
  sujet: string;
  texte: string;
  bouton?: { libelle: string; url: string };
  /** Petite mention placée sous le bouton. */
  note?: string;
}

export type Envoyer = (message: Message) => Promise<void>;

/** Envoi par l'API Brevo. Sans clé, le message est écrit dans les journaux (développement). */
export function creerEnvoi(
  { BREVO_API_KEY: cle, EMAIL_EXPEDITEUR: expediteur }: { BREVO_API_KEY: string; EMAIL_EXPEDITEUR: string },
  journaliser: (texte: string) => void,
  requete: typeof fetch = fetch,
): Envoyer {
  if (!cle) {
    return async (m) =>
      journaliser(`E-mail non envoyé (BREVO_API_KEY absente)\nÀ : ${m.a}\nSujet : ${m.sujet}\n\n${enTexte(m)}`);
  }

  return async (m) => {
    const reponse = await requete("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": cle, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "FlexiPay", email: expediteur },
        to: [{ email: m.a }],
        subject: m.sujet,
        htmlContent: enHtml(m),
        // Pour les messageries qui n'affichent pas le HTML.
        textContent: enTexte(m),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!reponse.ok) {
      // Le code de Brevo suffit au diagnostic (clé refusée, expéditeur non validé…).
      const detail = (await reponse.json().catch(() => null)) as { code?: string; message?: string } | null;
      throw new Error(`Brevo ${reponse.status} ${detail?.code ?? ""} ${detail?.message ?? ""}`.trim());
    }
  };
}
