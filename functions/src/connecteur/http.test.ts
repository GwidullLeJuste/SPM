/**
 * Parcours complet comme Claude le fait : découverte, enregistrement, page de connexion,
 * code + PKCE, jetons, puis appels d'outils MCP avec le jeton.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { appDemo } from "./demo-serveur";

let serveur: Server;
let base = "";
const RETOUR = "https://claude.ai/api/mcp/auth_callback";

beforeAll(async () => {
  const { app } = appDemo();
  serveur = await new Promise<Server>((ok) => {
    const s = app.listen(0, () => ok(s));
  });
  base = `http://localhost:${(serveur.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => serveur.close(() => ok())));

const formulaire = (o: Record<string, string>) => new URLSearchParams(o).toString();
const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

/** Chaque enregistrement vient d'une autre adresse (10 par heure et par IP au plus) */
let n = 0;
const autreIp = () => `10.0.${Math.floor(++n / 250)}.${n % 250}`;

async function enregistrer(ip = autreIp()) {
  const r = await fetch(`${base}/oauth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ client_name: "Claude", redirect_uris: [RETOUR], token_endpoint_auth_method: "none" }),
  });
  expect(r.status).toBe(201);
  return ((await r.json()) as { client_id: string }).client_id;
}

async function connecter(email = "ludwig@spm-demo.fr", mdp = "demo", ip = "192.0.2.1") {
  const clientId = await enregistrer();
  const verif = randomBytes(32).toString("base64url");
  const defi = createHash("sha256").update(verif).digest("base64url");
  const demande = {
    client_id: clientId,
    redirect_uri: RETOUR,
    response_type: "code",
    state: "xyz",
    code_challenge: defi,
    code_challenge_method: "S256",
    resource: `${base}/mcp`,
  };
  const page = await fetch(`${base}/oauth/authorize?${formulaire(demande)}`);
  expect(page.status).toBe(200);
  expect(await page.text()).toContain("Connecter Claude");
  const post = await fetch(`${base}/oauth/authorize`, {
    method: "POST",
    headers: { ...FORM, "X-Forwarded-For": ip },
    body: formulaire({ ...demande, email, mot_de_passe: mdp }),
    redirect: "manual",
  });
  return { post, clientId, verif };
}

async function jetons() {
  const { post, clientId, verif } = await connecter();
  expect(post.status).toBe(302);
  const loc = new URL(post.headers.get("location") as string);
  expect(`${loc.origin}${loc.pathname}`).toBe(RETOUR);
  expect(loc.searchParams.get("state")).toBe("xyz");
  const code = loc.searchParams.get("code") as string;
  const r = await fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: FORM,
    body: formulaire({ grant_type: "authorization_code", code, code_verifier: verif, client_id: clientId, redirect_uri: RETOUR }),
  });
  expect(r.status).toBe(200);
  const j = (await r.json()) as { access_token: string; refresh_token: string };
  // Le même code ne sert qu'une fois
  const encore = await fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: FORM,
    body: formulaire({ grant_type: "authorization_code", code, code_verifier: verif, client_id: clientId, redirect_uri: RETOUR }),
  });
  expect(encore.status).toBe(400);
  return { ...j, clientId };
}

describe("découverte", () => {
  it("401 avec l'adresse des métadonnées, puis métadonnées", async () => {
    const r = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`);
    const pr = (await (await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).json()) as { resource: string; authorization_servers: string[] };
    expect(pr.resource).toBe(`${base}/mcp`);
    const as = (await (await fetch(`${pr.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json()) as Record<string, unknown>;
    expect(as.code_challenge_methods_supported).toEqual(["S256"]);
    expect(as.authorization_response_iss_parameter_supported).toBe(true);
    expect(as.scopes_supported).toContain("offline_access");
    expect(as.registration_endpoint).toBe(`${base}/oauth/register`);
  });
});

describe("connexion", () => {
  it("refuse une adresse de retour qui n'est pas Claude", async () => {
    const r = await fetch(`${base}/oauth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["https://pirate.example/cb"] }),
    });
    expect(r.status).toBe(400);
  });
  it("page de connexion au nom de ChatGPT, qui peut recevoir la réponse", async () => {
    const retour = "https://chatgpt.com/connector_platform_oauth_redirect";
    const r = await fetch(`${base}/oauth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": autreIp() },
      body: JSON.stringify({ client_name: "Claude", redirect_uris: [retour] }),
    });
    const { client_id } = (await r.json()) as { client_id: string };
    const demande = { client_id, redirect_uri: retour, response_type: "code", code_challenge: "a".repeat(43), code_challenge_method: "S256" };
    const page = await fetch(`${base}/oauth/authorize?${formulaire(demande)}`);
    const html = await page.text();
    expect(html).toContain("Connecter ChatGPT");
    expect(html).not.toContain("Claude");
    expect(page.headers.get("content-security-policy")).toContain("https://chatgpt.com");
  });
  it("mauvais mot de passe : la page revient avec l'erreur", async () => {
    const { post } = await connecter("ludwig@spm-demo.fr", "faux");
    expect(post.status).toBe(200);
    expect(await post.text()).toContain("mot de passe incorrect");
  });
  it("bloque après 5 essais", async () => {
    for (let i = 0; i < 5; i++) await connecter("romain@spm-demo.fr", "faux");
    const { post } = await connecter("romain@spm-demo.fr", "demo");
    expect(await post.text()).toContain("Trop d&#39;essais");
  });
  it("un collègue ne bloque pas le compte depuis une autre adresse", async () => {
    for (let i = 0; i < 6; i++) await connecter("ludwig@spm-demo.fr", "faux", "198.51.100.7");
    const { post } = await connecter("ludwig@spm-demo.fr", "demo", "203.0.113.9");
    expect(post.status).toBe(302);
  });
  it("enregistrements limités par adresse", async () => {
    const corps = JSON.stringify({ redirect_uris: [RETOUR] });
    const statuts: number[] = [];
    for (let i = 0; i < 11; i++) {
      const r = await fetch(`${base}/oauth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.99" },
        body: corps,
      });
      statuts.push(r.status);
    }
    expect(statuts.slice(0, 10).every((x) => x === 201)).toBe(true);
    expect(statuts[10]).toBe(429);
  });
  it("jeton de rafraîchissement tournant ; réutilisé = tout coupé", async () => {
    const { refresh_token, clientId } = await jetons();
    const r1 = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: FORM,
      body: formulaire({ grant_type: "refresh_token", refresh_token, client_id: clientId }),
    });
    expect(r1.status).toBe(200);
    const nouveau = (await r1.json()) as { access_token: string };
    const r2 = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: FORM,
      body: formulaire({ grant_type: "refresh_token", refresh_token, client_id: clientId }),
    });
    expect(r2.status).toBe(400);
    const mcp = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${nouveau.access_token}`, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(mcp.status).toBe(401);
  });
});

describe("outils MCP", () => {
  it("liste les outils et en appelle", async () => {
    const { access_token } = await jetons();
    const client = new Client({ name: "test", version: "1" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${access_token}` } },
      }),
    );
    const { tools } = await client.listTools();
    const noms = tools.map((t) => t.name);
    expect(noms).toEqual(
      expect.arrayContaining(["agenda", "programmer_rdv", "creer_urgence", "rediger_attestation", "rediger_devis", "modifier_devis", "photos_du_bon"]),
    );
    expect(tools.find((t) => t.name === "agenda")?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === "programmer_rdv")?.annotations?.readOnlyHint).toBe(false);
    const moi = (await client.callTool({ name: "qui_suis_je", arguments: {} })) as { content: { text: string }[] };
    expect(moi.content[0].text).toContain("Ludwig (technicien)");
    const refus = (await client.callTool({ name: "voir_bon", arguments: { numero_bon: "9999" } })) as { isError?: boolean };
    expect(refus.isError).toBe(true);
    const photos = (await client.callTool({ name: "photos_du_bon", arguments: { numero_bon: "1237" } })) as {
      content: { type: string }[];
    };
    expect(photos.content.filter((c) => c.type === "image")).toHaveLength(2);
    await client.close();
  });
});
