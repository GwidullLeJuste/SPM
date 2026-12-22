import { createHash, randomBytes } from "node:crypto";

import { creerOAuth, stockMemoire, type Comptes, type Jeton } from "./oauth";

const BASE = "https://spm.example";
const RETOUR = "https://claude.ai/api/mcp/auth_callback";

/** Connexion OAuth avec horloge et compte simulés (mot de passe changé = revoqueApres) */
let n = 0;
function monter() {
  let t = 1_000_000;
  const compte = { revoqueApres: 0, mdp: "bon", porte: null as Promise<void> | null };
  const comptes: Comptes = {
    async verifier(email, mdp) {
      return email === "a@spm.fr" && mdp === compte.mdp ? { uid: "u1" } : { erreur: "E-mail ou mot de passe incorrect." };
    },
    async profil() {
      if (compte.porte) await compte.porte;
      return { role: "admin", actif: true, revoqueApres: compte.revoqueApres };
    },
  };
  const stock = stockMemoire();
  const o = creerOAuth(stock, comptes, BASE, () => t);
  const avancer = (ms: number) => (t += ms);

  async function code(ip = "192.0.2.1", mdp = compte.mdp) {
    const r = (await o.enregistrer({ redirect_uris: [RETOUR] }, `10.0.${Math.floor(++n / 250)}.${n % 250}`)) as {
      corps: { client_id: string };
    };
    const clientId = r.corps.client_id;
    const verif = randomBytes(32).toString("base64url");
    const demande = {
      client_id: clientId,
      redirect_uri: RETOUR,
      response_type: "code",
      code_challenge: createHash("sha256").update(verif).digest("base64url"),
      code_challenge_method: "S256",
      resource: `${BASE}/mcp`,
    };
    const res = await o.autoriser({ ...demande, email: "a@spm.fr", mot_de_passe: mdp }, ip);
    if (!("redirection" in res)) return { res, clientId, verif, code: "" };
    return { res, clientId, verif, code: new URL(res.redirection).searchParams.get("code") as string };
  }
  const echanger = (c: { code: string; clientId: string; verif: string }) =>
    o.jeton({ grant_type: "authorization_code", code: c.code, code_verifier: c.verif, client_id: c.clientId, redirect_uri: RETOUR });

  return { o, stock, compte, avancer, code, echanger };
}

describe("OAuth du connecteur", () => {
  it("code gardé de côté puis mot de passe changé : refusé (F11)", async () => {
    const { compte, avancer, code, echanger } = monter();
    const c = await code();
    avancer(10_000);
    compte.revoqueApres = 1_005_000; // mot de passe changé après la création du code
    avancer(10_000);
    const r = await echanger(c);
    expect(r.statut).toBe(400);
  });

  it("session ouverte avec un code : coupée par un changement de mot de passe d'avant l'échange (F11)", async () => {
    const { o, compte, avancer, code, echanger } = monter();
    const c = await code();
    compte.revoqueApres = 1_000_500;
    avancer(1_000);
    expect((await echanger(c)).statut).toBe(400);
    void o;
  });

  it("code normal : jetons donnés", async () => {
    const { code, echanger } = monter();
    expect((await echanger(await code())).statut).toBe(200);
  });

  it("essais refusés par la limite de l'adresse : ne bloquent pas le compte ailleurs (F17)", async () => {
    const { code } = monter();
    for (let i = 0; i < 40; i++) await code("203.0.113.9", "faux");
    const r = await code("192.0.2.50");
    expect("redirection" in r.res).toBe(true);
  });

  it("compte bloqué par des essais de partout : la personne se connecte encore depuis un appareil connu (F17)", async () => {
    const { code } = monter();
    expect("redirection" in (await code("192.0.2.7")).res).toBe(true); // appareil déjà connecté
    for (let i = 0; i < 40; i++) await code(`198.51.100.${i}`, "faux");
    expect("redirection" in (await code("192.0.2.99")).res).toBe(false); // appareil inconnu : bloqué
    expect("redirection" in (await code("192.0.2.7")).res).toBe(true);
  });

  it("jeton volé utilisé en même temps que le vrai : la connexion coupée le reste (F27)", async () => {
    const { o, compte, code, echanger } = monter();
    const r = (await echanger(await code())) as { corps: { refresh_token: string } };
    const R1 = r.corps.refresh_token;
    let ouvrir = () => {};
    compte.porte = new Promise<void>((ok) => (ouvrir = ok));
    const voleur = o.jeton({ grant_type: "refresh_token", refresh_token: R1 }); // attend le profil
    await new Promise((ok) => setImmediate(ok));
    const vrai = await o.jeton({ grant_type: "refresh_token", refresh_token: R1 }); // réemploi : on coupe
    expect(vrai.statut).toBe(400);
    compte.porte = null;
    ouvrir();
    expect((await voleur).statut).toBe(400);
  });

  it("jetons écrits juste après la coupure de leur famille : refusés quand même (F27)", async () => {
    const { o, stock, code, echanger } = monter();
    const ecrits: [string, Jeton][] = [];
    const ajouter = stock.ajouterJeton.bind(stock);
    stock.ajouterJeton = async (h, j) => {
      ecrits.push([h, j]);
      return ajouter(h, j);
    };
    const r = (await echanger(await code())) as { corps: { access_token: string; refresh_token: string } };
    // la coupure passe (marque + effacement), puis l'écriture en cours arrive quand même
    await stock.couperFamille(ecrits[0][1].famille);
    for (const [h, j] of ecrits) await ajouter(h, j);
    expect(await o.utilisateur(`Bearer ${r.corps.access_token}`)).toBeNull();
    expect((await o.jeton({ grant_type: "refresh_token", refresh_token: r.corps.refresh_token })).statut).toBe(400);
  });

  it("ChatGPT : adresses de retour exactes seulement", async () => {
    const { o } = monter();
    let i = 0;
    const essai = async (uri: string) => (await o.enregistrer({ redirect_uris: [uri] }, `10.9.0.${++i}`)).statut;
    expect(await essai("https://chatgpt.com/connector_platform_oauth_redirect")).toBe(201);
    expect(await essai("https://chatgpt.com/connector/oauth/AbC_12-x")).toBe(201);
    for (const uri of [
      "http://chatgpt.com/connector_platform_oauth_redirect",
      "https://chatgpt.com/",
      "https://chatgpt.com/connector/oauth/",
      "https://chatgpt.com/connector/oauth/a/../../../autre",
      "https://chatgpt.com/connector/oauth/a?x=1",
      "https://chatgpt.com/connector/oauth/a\n",
      "https://chatgpt.com.pirate.example/connector/oauth/a",
      "https://chatgpt.com@pirate.example/connector/oauth/a",
    ])
      expect([uri, await essai(uri)]).toEqual([uri, 400]);
  });

  it("iss donné aussi dans les erreurs (exigé par ChatGPT, RFC 9207)", async () => {
    const { o } = monter();
    const r = (await o.enregistrer({ redirect_uris: [RETOUR] }, "10.8.0.1")) as { corps: { client_id: string } };
    const d = await o.lireDemande({ client_id: r.corps.client_id, redirect_uri: RETOUR, response_type: "token" });
    expect("redirection" in d && new URL(d.redirection).searchParams.get("iss")).toBe(BASE);
  });
});
