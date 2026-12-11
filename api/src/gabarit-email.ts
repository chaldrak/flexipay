import type { Message } from "./email.ts";

const echapper = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function enTexte({ texte, bouton, note }: Message) {
  return [texte, bouton && `${bouton.libelle} : ${bouton.url}`, note].filter(Boolean).join("\n\n");
}

/** Tableaux et styles en ligne : les messageries ignorent la plupart du CSS moderne. */
export function enHtml({ texte, bouton, note }: Message) {
  const paragraphes = texte
    .split("\n")
    .map((l) => `<p style="margin:0 0 12px">${echapper(l)}</p>`)
    .join("");
  // Texte violet foncé sur orange, comme dans l'application (contraste suffisant).
  const action = bouton
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0">
<tr><td bgcolor="#FF5C16" style="border-radius:12px">
<a href="${echapper(bouton.url)}" style="display:inline-block;padding:14px 28px;font-weight:bold;color:#360853;text-decoration:none">${echapper(bouton.libelle)}</a>
</td></tr></table>
<p style="margin:0 0 12px;font-size:12px;color:#6b6b6b">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br>
<span style="word-break:break-all">${echapper(bouton.url)}</span></p>`
    : "";

  return `<!DOCTYPE html>
<html lang="fr"><body style="margin:0;padding:24px;background:#f5f0f8;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f1f1f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td bgcolor="#360853" style="padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">FlexiPay</td></tr>
<tr><td style="padding:28px">
${paragraphes}
${action}
${note ? `<p style="margin:16px 0 0;font-size:13px;color:#6b6b6b">${echapper(note)}</p>` : ""}
</td></tr></table>
</body></html>`;
}
