/** Branchement du connecteur sur Firebase : comptes (Auth), stockage OAuth (Firestore). */
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";

import { roleEffectif } from "../montre/regles";
import type { Client, Code, Comptes, Jeton, Profil, StockOAuth } from "./oauth";

/** Collections lues et écrites par le serveur seulement (firestore.rules : tout refusé) */
export const COLLECTIONS = {
  clients: "connecteurClients",
  codes: "connecteurCodes",
  jetons: "connecteurJetons",
  essais: "connecteurEssais",
} as const;

/** Id de la marque d'une famille coupée (jamais un hachage de jeton : « coupee- » n'est pas hexadécimal) */
const marqueCoupee = (famille: string) => `coupee-${famille}`;
/** Plus long que la vie d'un jeton de rafraîchissement (30 j) */
const DUREE_MARQUE = 32 * 86_400_000;
const marque = () => ({ coupe: true, supprimeLe: new Date(Date.now() + DUREE_MARQUE) });

export function stockFirestore(): StockOAuth {
  const db = getFirestore();
  const c = (n: keyof typeof COLLECTIONS) => db.collection(COLLECTIONS[n]);
  return {
    async client(id) {
      const s = await c("clients").doc(id).get();
      return s.exists ? (s.data() as Client) : null;
    },
    async ajouterClient(id, v, supprimeLe) {
      // supprimeLe : suppression automatique d'un client plus utilisé (règle TTL Firestore)
      await c("clients").doc(id).set({ ...v, supprimeLe: new Date(supprimeLe) });
    },
    async prolongerClient(id, supprimeLe) {
      // update (pas set) : un client déjà effacé n'est pas recréé à moitié
      await c("clients")
        .doc(id)
        .update({ supprimeLe: new Date(supprimeLe) })
        .catch(() => undefined);
    },
    async ajouterCode(h, v) {
      // supprimeLe : suppression automatique (règle TTL Firestore sur ce champ)
      await c("codes").doc(h).set({ ...v, supprimeLe: new Date(v.expire) });
    },
    prendreCode(h) {
      const ref = c("codes").doc(h);
      return db.runTransaction(async (t) => {
        const s = await t.get(ref);
        if (!s.exists) return null;
        t.delete(ref);
        return s.data() as Code;
      });
    },
    async jeton(h) {
      const s = await c("jetons").doc(h).get();
      return s.exists ? (s.data() as Jeton) : null;
    },
    async ajouterJeton(h, v) {
      await c("jetons").doc(h).set({ ...v, supprimeLe: new Date(v.expire + 86_400_000) });
    },
    utiliserRafraichissement(h) {
      const ref = c("jetons").doc(h);
      return db.runTransaction(async (t) => {
        const s = await t.get(ref);
        if (!s.exists) return null;
        t.update(ref, { utilise: true });
        return s.data() as Jeton;
      });
    },
    async couperFamille(f) {
      // Marque d'abord (même collection, effacée par la règle TTL) : un jeton donné pendant la
      // coupure est refusé quand même (F27). Sans champ « famille » : jamais effacée ci-dessous.
      await c("jetons").doc(marqueCoupee(f)).set(marque());
      await effacer(db, (await c("jetons").where("famille", "==", f).get()).docs);
    },
    async familleCoupee(f) {
      return (await c("jetons").doc(marqueCoupee(f)).get()).exists;
    },
    async compterEssai(cle, fenetre, now, ajouter = true) {
      const ref = c("essais").doc(cle);
      if (!ajouter) {
        const s = await ref.get();
        return ((s.get("t") as number[] | undefined) ?? []).filter((x) => x > now - fenetre).length;
      }
      return db.runTransaction(async (t) => {
        const s = await t.get(ref);
        // 1000 dates au plus : le document reste petit même sous une rafale (le compte dépasse les limites)
        const l = ((s.get("t") as number[] | undefined) ?? []).filter((x) => x > now - fenetre).slice(-999);
        l.push(now);
        t.set(ref, { t: l, supprimeLe: new Date(now + fenetre) });
        return l.length;
      });
    },
    async effacerEssais(cle) {
      await c("essais").doc(cle).delete();
    },
  };
}

const MESSAGES: Record<string, string> = {
  INVALID_LOGIN_CREDENTIALS: "E-mail ou mot de passe incorrect.",
  INVALID_PASSWORD: "E-mail ou mot de passe incorrect.",
  EMAIL_NOT_FOUND: "E-mail ou mot de passe incorrect.",
  INVALID_EMAIL: "Adresse e-mail invalide.",
  USER_DISABLED: "Compte désactivé, contactez l'administrateur.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Trop de tentatives. Réessayez dans quelques minutes.",
};

/**
 * Comptes Firebase. Le mot de passe est vérifié par Firebase Auth (API REST, clé web publique
 * de l'appli : variable SPM_WEB_API_KEY). Le profil est relu à chaque appel (gardé 1 minute).
 */
export function comptesFirebase(cleWeb: string): Comptes {
  const cache = new Map<string, { at: number; p: Profil | null }>();
  return {
    async verifier(email, motDePasse) {
      if (!cleWeb) return { erreur: "Connecteur pas encore configuré (clé web manquante)." };
      const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cleWeb)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: motDePasse, returnSecureToken: false }),
      });
      const j = (await r.json().catch(() => ({}))) as { localId?: string; error?: { message?: string } };
      if (r.ok && j.localId) return { uid: j.localId };
      const code = (j.error?.message ?? "").split(" ")[0];
      return { erreur: MESSAGES[code] ?? "Connexion impossible. Réessayez." };
    },
    async profil(uid) {
      const c = cache.get(uid);
      if (c && Date.now() - c.at < 60_000) return c.p;
      let p: Profil | null = null;
      try {
        const [u, doc] = await Promise.all([getAuth().getUser(uid), getFirestore().doc(`users/${uid}`).get()]);
        p = {
          role: roleEffectif((u.customClaims ?? {}) as Record<string, unknown>),
          actif: !u.disabled && doc.exists && doc.get("active") !== false,
          revoqueApres: u.tokensValidAfterTime ? Date.parse(u.tokensValidAfterTime) : 0,
        };
      } catch {
        p = null;
      }
      cache.set(uid, { at: Date.now(), p });
      return p;
    },
  };
}

/** Coupe toutes les connexions Claude d'un compte (jetons effacés). */
export async function couperClaude(uid: string): Promise<number> {
  const db = getFirestore();
  const jetons = db.collection(COLLECTIONS.jetons);
  const s = await jetons.where("uid", "==", uid).get();
  // Familles marquées coupées d'abord : un jeton donné pendant la coupure est refusé aussi (F27)
  const familles = new Set(s.docs.map((d) => d.get("famille")).filter((f): f is string => typeof f === "string"));
  for (const f of familles) await jetons.doc(marqueCoupee(f)).set(marque());
  await effacer(db, s.docs);
  return s.size;
}

/** Efface par lots de 400 (une écriture groupée Firestore : 500 au plus) */
async function effacer(db: Firestore, docs: QueryDocumentSnapshot[]): Promise<void> {
  for (let i = 0; i < docs.length; i += 400) {
    const b = db.batch();
    docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
}


