/**
 * Aiguillage des adresses du connecteur (une seule Cloud Function, derrière Firebase Hosting) :
 *   /.well-known/…   découverte OAuth
 *   /oauth/…         connexion du compte SPM
 *   /mcp             les outils, pour Claude ou ChatGPT (jeton obligatoire)
 */
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { RoleMontre } from "../montre/regles";
import type { Depot } from "./depot";
import { serveurMcp } from "./mcp";
import { assistantDe, metadonneesRessource, metadonneesServeur, type OAuth } from "./oauth";
import { pageConnexion, pageErreur, type Variante } from "./page";

/** Ce qu'il faut d'une requête (Express, Firebase onRequest) */
export type Requete = IncomingMessage & {
  path: string;
  method: string;
  query: Record<string, unknown>;
  body?: unknown;
  get(nom: string): string | undefined;
};
export type Reponse = ServerResponse & {
  status(code: number): Reponse;
  set(nom: string, valeur: string): Reponse;
  json(corps: unknown): void;
  send(corps: string): void;
  redirect(code: number, url: string): void;
};

type Dependances = {
  oauth: (base: string) => OAuth;
  depot: () => Depot;
  /** Adresse publique (https://…web.app) ; sinon déduite de la requête */
  base?: string;
  variante?: Variante;
};

const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; " +
  "form-action 'self' https://claude.ai https://claude.com https://chatgpt.com http://localhost:* http://127.0.0.1:*";

function baseDe(req: Requete, fixe?: string): string {
  if (fixe) return fixe.replace(/\/+$/, "");
  const hote = (req.get("x-forwarded-host") ?? req.get("host") ?? "").split(",")[0].trim();
  const proto = hote.startsWith("localhost") || hote.startsWith("127.0.0.1") ? "http" : "https";
  return `${proto}://${hote}`;
}

/**
 * Adresse IP du client (limites d'essais). Derrière Hosting : 1re adresse de X-Forwarded-For.
 * Elle peut être inventée par le client : les limites par IP sont doublées d'une limite globale.
 */
function ipDe(req: Requete): string {
  const xff = (req.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return (xff || req.socket?.remoteAddress || "").slice(0, 64);
}

const objet = (b: unknown): Record<string, unknown> => (b && typeof b === "object" ? (b as Record<string, unknown>) : {});

export function creerAiguillage(deps: Dependances) {
  return async function aiguiller(req: Requete, res: Reponse): Promise<void> {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    const base = baseDe(req, deps.base);
    const oauth = deps.oauth(base);
    const chemin = req.path.replace(/\/+$/, "") || "/";
    const page = (code: number, html: string) => {
      res.status(code).set("Content-Type", "text/html; charset=utf-8").set("Content-Security-Policy", CSP).set("X-Frame-Options", "DENY").send(html);
    };

    try {
      if (req.method === "GET" && (chemin === "/.well-known/oauth-protected-resource" || chemin === "/.well-known/oauth-protected-resource/mcp")) {
        res.json(metadonneesRessource(base));
        return;
      }
      if (req.method === "GET" && chemin === "/.well-known/oauth-authorization-server") {
        res.json(metadonneesServeur(base));
        return;
      }
      if (req.method === "POST" && chemin === "/oauth/register") {
        const r = await oauth.enregistrer(req.body, ipDe(req));
        res.status(r.statut).json(r.corps);
        return;
      }
      if (chemin === "/oauth/authorize" && (req.method === "GET" || req.method === "POST")) {
        const r = req.method === "GET" ? await oauth.lireDemande(req.query) : await oauth.autoriser(objet(req.body), ipDe(req));
        if ("faute" in r) return page(400, pageErreur(r.faute));
        if ("redirection" in r) return res.redirect(302, r.redirection);
        if ("demande" in r) {
          const champs = Object.fromEntries(Object.entries(r.demande).filter(([, v]) => v)) as Record<string, string>;
          return page(200, pageConnexion({ champs, assistant: assistantDe(champs.redirect_uri), variante: deps.variante }));
        }
        return page(200, pageConnexion({ ...r.page, assistant: assistantDe(r.page.champs.redirect_uri), variante: deps.variante }));
      }
      if (req.method === "POST" && chemin === "/oauth/token") {
        const r = await oauth.jeton(objet(req.body));
        res.status(r.statut).json(r.corps);
        return;
      }
      if (chemin === "/mcp") {
        const u = await oauth.utilisateur(req.get("authorization"));
        if (!u) {
          res
            .status(401)
            .set("WWW-Authenticate", `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="spm"`)
            .json({ error: "invalid_token", error_description: "Connectez votre compte SPM." });
          return;
        }
        if (req.method !== "POST") {
          res.status(405).set("Allow", "POST").json({ error: "method_not_allowed" });
          return;
        }
        const serveur = serveurMcp(deps.depot(), { uid: u.uid, role: u.role as RoleMontre });
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        res.on("close", () => {
          void transport.close();
          void serveur.close();
        });
        await serveur.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }
      res.status(404).json({ error: "not_found" });
    } catch (e) {
      console.error("connecteur: erreur", e);
      if (!res.headersSent) res.status(500).json({ error: "server_error" });
    }
  };
}
