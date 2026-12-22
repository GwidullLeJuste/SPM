/**
 * Connexion OAuth 2.1 du connecteur (ce que Claude et ChatGPT exigent d'un connecteur personnalisé) :
 *   - découverte : /.well-known/oauth-protected-resource[/mcp] et /.well-known/oauth-authorization-server
 *   - enregistrement dynamique du client (RFC 7591) : POST /oauth/register
 *   - autorisation avec PKCE S256 : GET/POST /oauth/authorize (page e-mail + mot de passe SPM)
 *   - jetons : POST /oauth/token (code -> jeton d'accès 1 h + jeton de rafraîchissement 30 j, tournant)
 *
 * Sécurité :
 *   - adresses de retour limitées à Claude (claude.ai / claude.com), à ChatGPT (chatgpt.com) et à l'ordinateur local (Claude Code) ;
 *   - seuls des hachages SHA-256 des codes et jetons sont gardés ;
 *   - un jeton de rafraîchissement déjà utilisé coupe toute la connexion (vol probable) ;
 *   - compte désactivé, rôle retiré ou mot de passe changé = accès de Claude coupé ;
 *   - 5 essais de mot de passe par adresse e-mail et par adresse IP, par quart d'heure (un collègue
 *     ne peut pas bloquer le compte d'un autre depuis chez lui), et 30 par adresse e-mail toutes IP
 *     confondues (l'IP transmise peut être inventée) ;
 *   - enregistrement de clients limité (10 par heure et par IP, 100 par heure en tout) ; un client
 *     non utilisé s'efface après 30 jours (TTL Firestore sur supprimeLe, repoussé à chaque jeton).
 */
import { createHash, randomBytes } from "node:crypto";

const PORTEE = "spm";
const DUREE_CODE = 5 * 60_000;
const DUREE_ACCES = 60 * 60_000;
const DUREE_RAFRAICHISSEMENT = 30 * 86_400_000;
const ESSAIS_MAX = 5;
const ESSAIS_MAX_EMAIL = 30;
const FENETRE_ESSAIS = 15 * 60_000;
/** Appareil (e-mail + adresse) déjà connecté : reconnu 90 jours */
const DUREE_CONNU = 90 * 86_400_000;
const INSCRIPTIONS_MAX_IP = 10;
const INSCRIPTIONS_MAX = 100;
const FENETRE_INSCRIPTIONS = 60 * 60_000;
/** Un client sans jeton émis depuis 30 jours s'efface (TTL) */
const DUREE_CLIENT = 30 * 86_400_000;

const hacher = (s: string) => createHash("sha256").update(s).digest("hex");
const aleatoire = () => randomBytes(32).toString("base64url");

export type Client = { redirectUris: string[]; nom: string; creeLe: number };
export type Code = {
  uid: string;
  clientId: string;
  redirectUri: string;
  defi: string;
  expire: number;
  /** Heure de la connexion (mot de passe vérifié) : un changement de mot de passe d'après l'annule (F11) */
  creeLe: number;
};
export type Jeton = {
  uid: string;
  clientId: string;
  type: "acces" | "rafraichissement";
  famille: string;
  /** Début de la connexion (pour « mot de passe changé depuis ») */
  connecteLe: number;
  expire: number;
  utilise?: boolean;
};

/** Stockage (Firestore en vrai, mémoire pour les tests et la démo) */
export interface StockOAuth {
  client(id: string): Promise<Client | null>;
  /** `supprimeLe` : effacé après cette date (TTL Firestore) */
  ajouterClient(id: string, c: Client, supprimeLe: number): Promise<void>;
  /** Repousse l'effacement d'un client encore utilisé */
  prolongerClient(id: string, supprimeLe: number): Promise<void>;
  ajouterCode(hash: string, c: Code): Promise<void>;
  /** Lit et efface le code d'un coup (usage unique) */
  prendreCode(hash: string): Promise<Code | null>;
  jeton(hash: string): Promise<Jeton | null>;
  ajouterJeton(hash: string, j: Jeton): Promise<void>;
  /** Marque utilisé et renvoie l'état d'avant (null si inconnu) */
  utiliserRafraichissement(hash: string): Promise<Jeton | null>;
  couperFamille(famille: string): Promise<void>;
  /** Famille coupée (marque gardée tant qu'un jeton de la famille pourrait servir, F27) */
  familleCoupee(famille: string): Promise<boolean>;
  /** Compte un essai ; renvoie le nombre d'essais de la fenêtre */
  /** Ajoute un essai (sauf `ajouter: false`) et renvoie le nombre d'essais dans la fenêtre */
  compterEssai(cle: string, fenetre: number, now: number, ajouter?: boolean): Promise<number>;
  effacerEssais(cle: string): Promise<void>;
}

export type Demande = {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  state: string;
  code_challenge: string;
  code_challenge_method: string;
  scope: string;
  resource: string;
};

export type Profil = { role: string | null; actif: boolean; revoqueApres: number };

/** Comptes SPM (Firebase Auth en vrai) */
export interface Comptes {
  /** uid si e-mail et mot de passe sont bons ; sinon message d'erreur en français */
  verifier(email: string, motDePasse: string): Promise<{ uid: string } | { erreur: string }>;
  profil(uid: string): Promise<Profil | null>;
}

/**
 * Adresses de retour de ChatGPT (doc OpenAI « Authentication », 22/12) : la fixe, donnée aux serveurs
 * qui renvoient `iss` (RFC 9207, notre cas), et celle propre à chaque connecteur.
 */
const RETOUR_CHATGPT = /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[A-Za-z0-9_-]{1,128})$/;

/** Assistant qui se connecte : d'après l'adresse de retour (vérifiée), jamais le nom qu'il se donne */
export const assistantDe = (redirectUri: string | undefined): "ChatGPT" | "Claude" =>
  RETOUR_CHATGPT.test(redirectUri ?? "") ? "ChatGPT" : "Claude";

/** Adresses de retour acceptées : Claude (web, ordi, téléphone), ChatGPT, et Claude Code en local. */
function retourAutorise(uri: string): boolean {
  if (uri === "https://claude.ai/api/mcp/auth_callback" || uri === "https://claude.com/api/mcp/auth_callback") return true;
  if (RETOUR_CHATGPT.test(uri)) return true;
  try {
    const u = new URL(uri);
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1") && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function metadonneesServeur(base: string) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    // offline_access : ChatGPT le cherche pour rester connecté (le jeton de rafraîchissement est toujours donné)
    scopes_supported: [PORTEE, "offline_access"],
    // `iss` est dans toutes les réponses, erreurs comprises : ChatGPT prend alors son adresse de retour fixe
    authorization_response_iss_parameter_supported: true,
  };
}

export function metadonneesRessource(base: string) {
  return {
    resource: `${base}/mcp`,
    authorization_servers: [base],
    scopes_supported: [PORTEE],
    bearer_methods_supported: ["header"],
    resource_name: "SPM Bons",
  };
}

const ROLES_OK = ["admin", "secretaire", "ouvrier"];
const profilValide = (p: Profil | null): p is Profil => !!p && p.actif && !!p.role && ROLES_OK.includes(p.role);

type ErreurOAuth = { statut: number; corps: { error: string; error_description?: string } };
const erreur = (statut: number, error: string, error_description?: string): ErreurOAuth => ({
  statut,
  corps: { error, ...(error_description ? { error_description } : {}) },
});

export function creerOAuth(stock: StockOAuth, comptes: Comptes, base: string, maintenant: () => number = Date.now) {
  /** Paramètres de la demande d'autorisation, vérifiés (GET et POST) */
  async function lireDemande(
    q: Record<string, unknown>,
  ): Promise<{ faute: string } | { redirection: string } | { demande: Demande }> {
    const s = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
    const d: Demande = {
      client_id: s("client_id"),
      redirect_uri: s("redirect_uri"),
      response_type: s("response_type"),
      state: s("state"),
      code_challenge: s("code_challenge"),
      code_challenge_method: s("code_challenge_method"),
      scope: s("scope"),
      resource: s("resource"),
    };
    const client = d.client_id ? await stock.client(d.client_id) : null;
    if (!client) return { faute: "Application inconnue. Retirez puis rajoutez le connecteur dans votre assistant." } as const;
    if (!client.redirectUris.includes(d.redirect_uri) || !retourAutorise(d.redirect_uri))
      return { faute: "Adresse de retour refusée." } as const;
    // À partir d'ici, les erreurs repartent vers l'assistant
    const retour = (e: string, desc: string) => {
      const u = new URL(d.redirect_uri);
      u.searchParams.set("error", e);
      u.searchParams.set("error_description", desc);
      if (d.state) u.searchParams.set("state", d.state);
      u.searchParams.set("iss", base);
      return { redirection: u.toString() } as const;
    };
    if (d.response_type !== "code") return retour("unsupported_response_type", "code seulement");
    if (!/^[A-Za-z0-9_-]{43,128}$/.test(d.code_challenge) || d.code_challenge_method !== "S256")
      return retour("invalid_request", "PKCE S256 obligatoire");
    if (d.resource && d.resource !== `${base}/mcp` && d.resource !== base)
      return retour("invalid_target", "ressource inconnue");
    return { demande: d } as const;
  }

  return {
    async enregistrer(corps: unknown, ip = ""): Promise<{ statut: number; corps: object }> {
      // Adresse publique : nombre d'enregistrements limité (par IP, puis en tout)
      const now = maintenant();
      if ((await stock.compterEssai(`inscription-${hacher(ip)}`, FENETRE_INSCRIPTIONS, now)) > INSCRIPTIONS_MAX_IP)
        return erreur(429, "too_many_requests", "Trop d'enregistrements. Réessayez dans une heure.");
      if ((await stock.compterEssai("inscriptions", FENETRE_INSCRIPTIONS, now)) > INSCRIPTIONS_MAX)
        return erreur(429, "too_many_requests", "Trop d'enregistrements. Réessayez dans une heure.");
      const c = (corps ?? {}) as Record<string, unknown>;
      const uris = Array.isArray(c.redirect_uris) ? c.redirect_uris.filter((x): x is string => typeof x === "string") : [];
      if (!uris.length || uris.length > 5 || !uris.every(retourAutorise))
        return erreur(400, "invalid_redirect_uri", "Adresses de retour autorisées : Claude et ChatGPT seulement.");
      const methode = c.token_endpoint_auth_method ?? "none";
      if (methode !== "none") return erreur(400, "invalid_client_metadata", "token_endpoint_auth_method: none");
      const id = aleatoire();
      const nom = typeof c.client_name === "string" ? c.client_name.slice(0, 100) : "Claude";
      await stock.ajouterClient(id, { redirectUris: uris, nom, creeLe: now }, now + DUREE_CLIENT);
      return {
        statut: 201,
        corps: {
          client_id: id,
          client_id_issued_at: Math.floor(maintenant() / 1000),
          client_name: nom,
          redirect_uris: uris,
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        },
      };
    },

    lireDemande,

    /** POST de la page : vérifie le mot de passe et renvoie vers l'assistant avec un code */
    async autoriser(
      corps: Record<string, unknown>,
      ip = "",
    ): Promise<
      | { redirection: string }
      | { faute: string }
      | { page: { champs: Record<string, string>; email: string; erreur: string } }
    > {
      const r = await lireDemande(corps);
      if (!("demande" in r)) return r;
      const d = r.demande;
      const champs = Object.fromEntries(Object.entries(d).filter(([, v]) => v)) as Record<string, string>;
      const email = typeof corps.email === "string" ? corps.email.trim().toLowerCase().slice(0, 200) : "";
      const mdp = typeof corps.mot_de_passe === "string" ? corps.mot_de_passe : "";
      const page = (e: string) => ({ page: { champs, email, erreur: e } });
      if (!email || !mdp) return page("Saisissez votre e-mail et votre mot de passe.");
      // Par e-mail et IP (un collègue ne bloque pas le compte d'un autre), et par e-mail en tout
      const cle = hacher(`${email}|${ip}`);
      const cleEmail = hacher(email);
      const cleConnu = hacher(`connu|${email}|${ip}`);
      const tropEssais = page("Trop d'essais. Réessayez dans un quart d'heure.");
      // Essai refusé par la limite de l'adresse : il ne compte pas pour le compte (F17)
      if ((await stock.compterEssai(cle, FENETRE_ESSAIS, maintenant())) > ESSAIS_MAX) return tropEssais;
      // Appareil où ce compte s'est déjà connecté : pas bloqué par les essais faits ailleurs (F17)
      const connu = (await stock.compterEssai(cleConnu, DUREE_CONNU, maintenant(), false)) > 0;
      if (!connu && (await stock.compterEssai(cleEmail, FENETRE_ESSAIS, maintenant())) > ESSAIS_MAX_EMAIL)
        return tropEssais;
      const v = await comptes.verifier(email, mdp);
      if ("erreur" in v) return page(v.erreur);
      const p = await comptes.profil(v.uid);
      if (!profilValide(p)) return page("Ce compte n'a pas accès à SPM Bons, ou il est désactivé.");
      await stock.effacerEssais(cle);
      await stock.effacerEssais(cleEmail);
      await stock.effacerEssais(cleConnu);
      await stock.compterEssai(cleConnu, DUREE_CONNU, maintenant());
      const code = aleatoire();
      await stock.ajouterCode(hacher(code), {
        uid: v.uid,
        clientId: d.client_id,
        redirectUri: d.redirect_uri,
        defi: d.code_challenge,
        creeLe: maintenant(),
        expire: maintenant() + DUREE_CODE,
      });
      const u = new URL(d.redirect_uri);
      u.searchParams.set("code", code);
      if (d.state) u.searchParams.set("state", d.state);
      u.searchParams.set("iss", base);
      return { redirection: u.toString() };
    },

    async jeton(corps: Record<string, unknown>): Promise<{ statut: number; corps: object }> {
      const s = (k: string) => (typeof corps[k] === "string" ? (corps[k] as string) : "");
      const now = maintenant();
      const emettre = async (uid: string, clientId: string, famille: string, connecteLe: number) => {
        const acces = aleatoire();
        const rafraichissement = aleatoire();
        await stock.ajouterJeton(hacher(acces), { uid, clientId, type: "acces", famille, connecteLe, expire: now + DUREE_ACCES });
        await stock.ajouterJeton(hacher(rafraichissement), {
          uid,
          clientId,
          type: "rafraichissement",
          famille,
          connecteLe,
          expire: now + DUREE_RAFRAICHISSEMENT,
        });
        // Client encore utilisé : gardé tant que son jeton de rafraîchissement peut servir
        await stock.prolongerClient(clientId, now + DUREE_RAFRAICHISSEMENT + DUREE_CLIENT);
        return {
          statut: 200,
          corps: {
            access_token: acces,
            token_type: "Bearer",
            expires_in: DUREE_ACCES / 1000,
            refresh_token: rafraichissement,
            scope: PORTEE,
          },
        };
      };

      if (s("grant_type") === "authorization_code") {
        const code = await stock.prendreCode(hacher(s("code")));
        if (!code || code.expire < now) return erreur(400, "invalid_grant", "code expiré ou déjà utilisé");
        if (code.clientId !== s("client_id") || code.redirectUri !== s("redirect_uri"))
          return erreur(400, "invalid_grant", "client ou adresse de retour différents");
        const verif = s("code_verifier");
        if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verif) || createHash("sha256").update(verif).digest("base64url") !== code.defi)
          return erreur(400, "invalid_grant", "PKCE invalide");
        const p = await comptes.profil(code.uid);
        if (!profilValide(p)) return erreur(400, "invalid_grant", "compte désactivé");
        // Session datée de la connexion, pas de l'échange : un mot de passe changé entre les deux l'annule
        const connecteLe = typeof code.creeLe === "number" ? code.creeLe : 0;
        if (p.revoqueApres > connecteLe) return erreur(400, "invalid_grant", "reconnexion nécessaire");
        return emettre(code.uid, code.clientId, aleatoire(), connecteLe);
      }

      if (s("grant_type") === "refresh_token") {
        const h = hacher(s("refresh_token"));
        const j = await stock.utiliserRafraichissement(h);
        if (!j || j.type !== "rafraichissement") return erreur(400, "invalid_grant", "jeton inconnu");
        if (j.utilise) {
          // Le même jeton revient : quelqu'un d'autre l'a peut-être. On coupe tout.
          await stock.couperFamille(j.famille);
          return erreur(400, "invalid_grant", "jeton déjà utilisé");
        }
        if (j.expire < now || (s("client_id") && s("client_id") !== j.clientId)) return erreur(400, "invalid_grant", "jeton expiré");
        const p = await comptes.profil(j.uid);
        if (!profilValide(p) || p.revoqueApres > j.connecteLe) {
          await stock.couperFamille(j.famille);
          return erreur(400, "invalid_grant", "reconnexion nécessaire");
        }
        // Coupée entre-temps (jeton réemployé ailleurs) : rien de nouveau (F27)
        if (await stock.familleCoupee(j.famille)) return erreur(400, "invalid_grant", "jeton déjà utilisé");
        return emettre(j.uid, j.clientId, j.famille, j.connecteLe);
      }
      return erreur(400, "unsupported_grant_type");
    },

    /** Jeton d'accès d'une requête MCP -> uid, ou null (401) */
    async utilisateur(entete: string | undefined): Promise<{ uid: string; role: string } | null> {
      const m = /^Bearer ([A-Za-z0-9_-]{20,})$/.exec(entete ?? "");
      if (!m) return null;
      const j = await stock.jeton(hacher(m[1]));
      if (!j || j.type !== "acces" || j.expire < maintenant()) return null;
      const p = await comptes.profil(j.uid);
      if (!profilValide(p) || p.revoqueApres > j.connecteLe) return null;
      // Jeton donné pendant qu'on coupait sa famille : jamais accepté (F27)
      if (await stock.familleCoupee(j.famille)) return null;
      return { uid: j.uid, role: p.role as string };
    },
  };
}

export type OAuth = ReturnType<typeof creerOAuth>;

/** Stockage en mémoire (tests, démo locale) */
export function stockMemoire(): StockOAuth {
  const clients = new Map<string, Client>();
  const codes = new Map<string, Code>();
  const jetons = new Map<string, Jeton>();
  const essais = new Map<string, number[]>();
  const coupees = new Set<string>();
  return {
    async client(id) {
      return clients.get(id) ?? null;
    },
    async ajouterClient(id, c) {
      clients.set(id, c);
    },
    async prolongerClient() {
      // en mémoire : rien ne s'efface
    },
    async ajouterCode(h, c) {
      codes.set(h, c);
    },
    async prendreCode(h) {
      const c = codes.get(h) ?? null;
      codes.delete(h);
      return c;
    },
    async jeton(h) {
      return jetons.get(h) ?? null;
    },
    async ajouterJeton(h, j) {
      jetons.set(h, j);
    },
    async utiliserRafraichissement(h) {
      const j = jetons.get(h);
      if (!j) return null;
      jetons.set(h, { ...j, utilise: true });
      return { ...j };
    },
    async couperFamille(f) {
      for (const [h, j] of jetons) if (j.famille === f) jetons.delete(h);
      coupees.add(f);
    },
    async familleCoupee(f) {
      return coupees.has(f);
    },
    async compterEssai(cle, fenetre, now, ajouter = true) {
      const l = (essais.get(cle) ?? []).filter((t) => t > now - fenetre);
      if (!ajouter) return l.length;
      l.push(now);
      essais.set(cle, l);
      return l.length;
    },
    async effacerEssais(cle) {
      essais.delete(cle);
    },
  };
}
