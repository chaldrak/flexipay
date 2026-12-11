import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage, type CreateSiweMessageParameters } from "viem/siwe";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerApp } from "../src/app.ts";
import { creerBase } from "../src/db.ts";
import { URL_TEST } from "./base-de-test.ts";

const ORIGINE = "http://localhost:5173";
const base = creerBase(URL_TEST);
let app: ReturnType<typeof creerApp>;
const compte = privateKeyToAccount(generatePrivateKey());

beforeEach(async () => {
  await base.session.deleteMany();
  await base.nonce.deleteMany();
  await base.user.deleteMany();
  // Une application neuve par test remet à zéro la limite de débit.
  app = creerApp({ verifierBase: async () => 1, comptes: { base, origine: ORIGINE } });
});
afterAll(() => base.$disconnect());

async function demanderNonce() {
  const r = await app.inject({ method: "POST", url: "/auth/nonce" });
  return r.json().nonce as string;
}

async function signer(modifs: Partial<CreateSiweMessageParameters> = {}, signataire = compte) {
  const message = createSiweMessage({
    address: compte.address,
    chainId: 11155111,
    domain: "localhost:5173",
    uri: ORIGINE,
    version: "1",
    nonce: modifs.nonce ?? (await demanderNonce()),
    ...modifs,
  });
  return { message, signature: await signataire.signMessage({ message }) };
}

const verifier = (payload: object) => app.inject({ method: "POST", url: "/auth/verify", payload });

async function seConnecter() {
  const r = await verifier(await signer());
  const { name, value } = r.cookies[0]!;
  return { [name]: value };
}

const profil = { nomAffichage: "École Les Palmiers", email: "contact@example.com", notificationMail: true, notificationPush: false };

describe("connexion par signature", () => {
  it("ouvre une session avec un cookie protégé", async () => {
    const r = await verifier(await signer());
    expect(r.statusCode).toBe(200);
    expect(r.json().adresse).toBe(compte.address.toLowerCase());
    expect(r.cookies[0]).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  });

  it("ne stocke pas le jeton en clair", async () => {
    const cookies = await seConnecter();
    const session = await base.session.findFirstOrThrow();
    expect(Object.values(cookies)).not.toContain(session.empreinte);
  });

  it("refuse de rejouer une signature", async () => {
    const signe = await signer();
    expect((await verifier(signe)).statusCode).toBe(200);
    expect((await verifier(signe)).statusCode).toBe(401);
  });

  it("refuse la signature d'un autre compte", async () => {
    const intrus = privateKeyToAccount(generatePrivateKey());
    expect((await verifier(await signer({}, intrus))).statusCode).toBe(401);
  });

  it.each([
    ["un autre site", { domain: "pirate.example" }],
    ["une autre origine", { uri: "https://pirate.example" }],
    ["un autre réseau", { chainId: 1 }],
    ["un nonce inventé", { nonce: "abcdefgh12345678" }],
    ["un message ancien", { issuedAt: new Date(Date.now() - 3_600_000) }],
    ["un message expiré", { expirationTime: new Date(Date.now() - 1000) }],
  ])("refuse %s", async (_, modifs) => {
    expect((await verifier(await signer(modifs))).statusCode).toBe(401);
  });

  it("refuse un nonce expiré", async () => {
    const signe = await signer();
    await base.nonce.updateMany({ data: { expireLe: new Date(Date.now() - 1000) } });
    expect((await verifier(signe)).statusCode).toBe(401);
  });

  it("ferme la session à la déconnexion", async () => {
    const cookies = await seConnecter();
    await app.inject({ method: "POST", url: "/auth/logout", cookies });
    expect((await app.inject({ method: "GET", url: "/me", cookies })).statusCode).toBe(401);
  });

  it("limite le nombre de demandes", async () => {
    for (let i = 0; i < 20; i++) await demanderNonce();
    expect((await app.inject({ method: "POST", url: "/auth/nonce" })).statusCode).toBe(429);
  });
});

describe("profil", () => {
  it("exige une session", async () => {
    expect((await app.inject({ method: "GET", url: "/me" })).statusCode).toBe(401);
    expect((await app.inject({ method: "PUT", url: "/me", payload: profil })).statusCode).toBe(401);
  });

  it("s'enregistre et se relit", async () => {
    const cookies = await seConnecter();
    await app.inject({ method: "PUT", url: "/me", cookies, payload: profil });
    expect((await app.inject({ method: "GET", url: "/me", cookies })).json()).toMatchObject(profil);
  });

  it("efface un champ laissé vide", async () => {
    const cookies = await seConnecter();
    const r = await app.inject({ method: "PUT", url: "/me", cookies, payload: { ...profil, email: "" } });
    expect(r.json().email).toBeNull();
  });

  it("refuse un e-mail invalide ou un champ inconnu", async () => {
    const cookies = await seConnecter();
    for (const payload of [{ ...profil, email: "non" }, { ...profil, role: "arbitre" }]) {
      expect((await app.inject({ method: "PUT", url: "/me", cookies, payload })).statusCode).toBe(400);
    }
  });

  it("n'expose publiquement que le nom", async () => {
    const cookies = await seConnecter();
    await app.inject({ method: "PUT", url: "/me", cookies, payload: profil });
    const r = await app.inject({ method: "GET", url: `/profils/${compte.address}` });
    expect(r.json()).toEqual({ adresse: compte.address.toLowerCase(), nomAffichage: profil.nomAffichage });
  });
});
