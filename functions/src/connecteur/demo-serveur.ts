/**
 * Connecteur complet en local, avec les données de démo (rien de réel) :
 * mêmes adresses et même connexion OAuth qu'en vrai. Comptes : ludwig@spm-demo.fr,
 * romain@spm-demo.fr, bureau@spm-demo.fr, mot de passe « demo ».
 * Sert aux tests (http.test.ts) et au script scripts/connecteur-demo.ts.
 */
import express from "express";

import { DEMO, depotDemo } from "./depot-demo";
import { creerAiguillage, type Reponse, type Requete } from "./http";
import { creerOAuth, stockMemoire, type Comptes } from "./oauth";
import type { Variante } from "./page";

const COMPTES: Record<string, { uid: string; role: string }> = {
  "ludwig@spm-demo.fr": { uid: DEMO.ludwig, role: "ouvrier" },
  "romain@spm-demo.fr": { uid: DEMO.romain, role: "ouvrier" },
  "bureau@spm-demo.fr": { uid: DEMO.bureau, role: "secretaire" },
};

export const comptesDemo: Comptes = {
  async verifier(email, mdp) {
    const c = COMPTES[email];
    return c && mdp === "demo" ? { uid: c.uid } : { erreur: "E-mail ou mot de passe incorrect." };
  },
  async profil(uid) {
    const c = Object.values(COMPTES).find((x) => x.uid === uid);
    return c ? { role: c.role, actif: true, revoqueApres: 0 } : null;
  },
};

export function appDemo(o: { base?: string; variante?: Variante; maintenant?: number } = {}) {
  const depot = depotDemo(o.maintenant);
  const stock = stockMemoire();
  const aiguiller = creerAiguillage({
    oauth: (base) => creerOAuth(stock, comptesDemo, base),
    depot: () => depot,
    base: o.base,
    variante: o.variante,
  });
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res) => {
    void aiguiller(req as unknown as Requete, res as unknown as Reponse);
  });
  return { app, depot };
}
