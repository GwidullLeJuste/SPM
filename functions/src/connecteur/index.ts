/**
 * Connecteur Claude (serveur MCP distant) : piloter SPM Bons depuis le chat Claude
 * (claude.ai, appli Claude sur ordinateur et téléphone), avec le compte SPM de la personne.
 *
 * Adresse à donner à Claude : https://<projet>.web.app/mcp (Firebase Hosting -> cette fonction,
 * voir les « rewrites » de firebase.json). Mise en place : docs/connecteur-claude.md.
 */
import { defineString } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";

import { depotFirestore } from "./depot-firestore";
import { comptesFirebase, couperClaude, stockFirestore } from "./firebase";
import { creerAiguillage, type Requete, type Reponse } from "./http";
import { creerOAuth } from "./oauth";

const CLE_WEB = defineString("SPM_WEB_API_KEY", { default: "", description: "Clé web Firebase de l'appli (apiKey)" });
const URL_PUBLIQUE = defineString("CONNECTEUR_URL", {
  default: "",
  description: "Adresse publique du connecteur, ex. https://spm-bons.web.app (vide : déduite)",
});
const PAGE = defineString("CONNECTEUR_PAGE", { default: "B", description: "Modèle de la page de connexion (A ou B)" });

let aiguillage: ReturnType<typeof creerAiguillage> | null = null;

export const connecteur = onRequest({ memory: "512MiB", timeoutSeconds: 120, maxInstances: 5 }, async (req, res) => {
  if (!aiguillage) {
    const stock = stockFirestore();
    const comptes = comptesFirebase(CLE_WEB.value());
    aiguillage = creerAiguillage({
    oauth: (base) => creerOAuth(stock, comptes, base),
    depot: depotFirestore,
    base: URL_PUBLIQUE.value() || undefined,
    variante: PAGE.value() === "A" ? "A" : "B",
  });
  }
  await aiguillage(req as unknown as Requete, res as unknown as Reponse);
});

/** « Déconnecter Claude » : efface les accès de Claude pour son propre compte. */
export const connecteurCouper = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Connectez-vous.");
  return { coupes: await couperClaude(req.auth.uid) };
});
