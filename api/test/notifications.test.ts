import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerApp } from "../src/app.ts";
import { COOKIE, ouvrirSession } from "../src/auth.ts";
import { creerBase } from "../src/db.ts";
import { creerEnvoi, type Message } from "../src/email.ts";
import { envoyerNotifications } from "../src/notifications.ts";
import { URL_TEST } from "./base-de-test.ts";

const base = creerBase(URL_TEST);
const contrat = "0x" + "c".repeat(40);
const client = "0x" + "a".repeat(40);
const marchand = "0x" + "b".repeat(40);
const origine = "http://localhost:5173";
const maintenant = new Date("2026-12-11T12:00:00Z");
const secondes = maintenant.getTime() / 1000;
const options = { contrat, origine, maintenant };

let envoyes: Message[];
const envoyer = async (m: Message) => void envoyes.push(m);

beforeEach(async () => {
  envoyes = [];
  await base.notification.deleteMany();
  await base.echeance.deleteMany();
  await base.plan.deleteMany();
  await base.session.deleteMany();
  await base.user.deleteMany();
});
afterAll(() => base.$disconnect());

const abonne = (adresse: string, modifs = {}) =>
  base.user.create({ data: { adresse, email: `${adresse.slice(2, 3)}@example.com`, emailVerifie: true, ...modifs } });

const plan = (jours: number, modifs = {}) =>
  base.plan.create({
    data: {
      contrat,
      planId: 0n,
      client,
      marchand,
      montantTotal: "100000000",
      nbEcheances: 2,
      dateLimite: String(secondes + jours * 86_400),
      hashDossier: "0x" + "d".repeat(64),
      creeLe: maintenant,
      ...modifs,
    },
  });

const echeance = (payeeLe: Date) =>
  base.echeance.create({
    data: { contrat, planId: 0n, numero: 1, montant: "50000000", payeeLe, transaction: "0x" + "1".repeat(64) },
  });

describe("rappel de date limite", () => {
  it("prévient le client une seule fois", async () => {
    await abonne(client);
    await plan(5);
    await envoyerNotifications(base, envoyer, options);
    await envoyerNotifications(base, envoyer, options);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]!.texte).toContain("2 échéance(s)");
  });

  it("envoie un second rappel la veille", async () => {
    await abonne(client);
    await plan(5);
    await envoyerNotifications(base, envoyer, options);
    await envoyerNotifications(base, envoyer, { ...options, maintenant: new Date(maintenant.getTime() + 4.5 * 86_400_000) });
    expect(envoyes).toHaveLength(2);
  });

  it.each([
    ["la date est lointaine", 30, {}],
    ["la date est passée", -1, {}],
    ["le plan est soldé", 5, { etat: "Solde" as const }],
  ])("se tait quand %s", async (_, jours, modifs) => {
    await abonne(client);
    await plan(jours, modifs);
    await envoyerNotifications(base, envoyer, options);
    expect(envoyes).toHaveLength(0);
  });

  it.each([
    ["l'adresse n'est pas confirmée", { emailVerifie: false }],
    ["les e-mails sont désactivés", { notificationMail: false }],
  ])("n'envoie rien quand %s", async (_, modifs) => {
    await abonne(client, modifs);
    await plan(5);
    await envoyerNotifications(base, envoyer, options);
    expect(envoyes).toHaveLength(0);
  });

  it("retente après un échec, cinq fois au plus", async () => {
    await abonne(client);
    await plan(5);
    let appels = 0;
    const panne = async () => {
      appels++;
      throw new Error("Brevo 500");
    };
    for (let i = 0; i < 8; i++) await envoyerNotifications(base, panne, options);
    expect(appels).toBe(5);
  });
});

describe("paiement enregistré", () => {
  it("prévient le client et le marchand", async () => {
    await abonne(client);
    await abonne(marchand);
    await plan(30);
    await echeance(new Date(maintenant.getTime() - 60_000));
    await envoyerNotifications(base, envoyer, options);
    expect(envoyes.map((m) => m.a).sort()).toEqual(["a@example.com", "b@example.com"]);
    expect(envoyes[0]!.texte).toContain("50 STT");
  });

  it("ignore les paiements de plus de 24 heures", async () => {
    await abonne(client);
    await plan(30);
    await echeance(new Date(maintenant.getTime() - 2 * 86_400_000));
    await envoyerNotifications(base, envoyer, options);
    expect(envoyes).toHaveLength(0);
  });
});

describe("confirmation de l'adresse", () => {
  async function enregistrer(email: string) {
    const app = creerApp({ verifierBase: async () => 1, comptes: { base, origine, envoyer } });
    const cookies = { [COOKIE]: (await ouvrirSession(base, client)).jeton };
    const r = await app.inject({
      method: "PUT",
      url: "/me",
      cookies,
      payload: { nomAffichage: "", email, notificationMail: true, notificationPush: true },
    });
    return { app, profil: r.json() };
  }
  const lien = () => envoyes.at(-1)!.bouton!.url.replace(`${origine}/api`, "");

  it("envoie un lien qui ne sert qu'une fois", async () => {
    const { app, profil } = await enregistrer("moi@example.com");
    expect(profil.emailVerifie).toBe(false);
    const url = lien();
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(200);
    expect((await base.user.findUniqueOrThrow({ where: { adresse: client } })).emailVerifie).toBe(true);
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(400);
  });

  it("redemande une confirmation quand l'adresse change", async () => {
    await abonne(client);
    const { profil } = await enregistrer("nouvelle@example.com");
    expect(profil.emailVerifie).toBe(false);
    expect(envoyes[0]!.a).toBe("nouvelle@example.com");
  });

  it("refuse un lien expiré ou inventé", async () => {
    const { app } = await enregistrer("moi@example.com");
    await base.user.update({ where: { adresse: client }, data: { emailJetonExpireLe: new Date(0) } });
    expect((await app.inject({ method: "GET", url: lien() })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/email/confirmer?jeton=faux" })).statusCode).toBe(400);
  });
});

describe("envoi par Brevo", () => {
  const config = { BREVO_API_KEY: "cle-de-test", EMAIL_EXPEDITEUR: "no-reply@example.com" };
  const message = { a: "x@example.com", sujet: "Sujet", texte: "Texte" };

  it("appelle l'API avec le bon format", async () => {
    let appel: [string, RequestInit] | undefined;
    const faux = (async (url: string, init: RequestInit) => {
      appel = [url, init];
      return new Response("{}", { status: 201 });
    }) as typeof fetch;
    await creerEnvoi(config, () => {}, faux)(message);

    expect(appel![0]).toBe("https://api.brevo.com/v3/smtp/email");
    expect(appel![1].headers).toMatchObject({ "api-key": "cle-de-test" });
    expect(JSON.parse(appel![1].body as string)).toMatchObject({
      sender: { name: "FlexiPay", email: "no-reply@example.com" },
      to: [{ email: "x@example.com" }],
      subject: "Sujet",
      textContent: "Texte",
    });
  });

  it("met le lien dans un bouton, et le garde dans la version texte", async () => {
    let corps: { htmlContent: string; textContent: string } | undefined;
    const faux = (async (_: string, init: RequestInit) => {
      corps = JSON.parse(init.body as string);
      return new Response("{}", { status: 201 });
    }) as typeof fetch;
    await creerEnvoi(config, () => {}, faux)({
      ...message,
      texte: "Montant <b> & suite",
      bouton: { libelle: "Confirmer", url: "https://example.com/?a=1&b=2" },
    });

    expect(corps!.htmlContent).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(corps!.htmlContent).toContain(">Confirmer</a>");
    expect(corps!.htmlContent).toContain("Montant &lt;b&gt; &amp; suite");
    expect(corps!.textContent).toContain("https://example.com/?a=1&b=2");
  });

  it("signale un refus sans révéler la clé", async () => {
    const faux = (async () =>
      new Response(JSON.stringify({ code: "unauthorized", message: "Key not found" }), { status: 401 })) as typeof fetch;
    await expect(creerEnvoi(config, () => {}, faux)(message)).rejects.toThrow("Brevo 401 unauthorized Key not found");
  });

  it("journalise au lieu d'envoyer quand la clé manque", async () => {
    const lignes: string[] = [];
    await creerEnvoi({ BREVO_API_KEY: "", EMAIL_EXPEDITEUR: "" }, (l) => lignes.push(l))(message);
    expect(lignes[0]).toContain("x@example.com");
  });
});
