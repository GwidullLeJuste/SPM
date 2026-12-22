/**
 * Prix des documents (`reportsPrix`) : lus et écrits par le bureau seul (voir lib/prix).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  type QueryConstraint,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import { debutEnDirect } from "@/lib/archives";
import { lire } from "@/lib/hors-ligne/stockage";
import { avecPrix, type Prix } from "@/lib/prix";
import type { Report } from "@/types/models";

import { auth, db } from "./firebase";
import type { ErrorCallback } from "./workOrders";

export const PRIX = "reportsPrix";

let connu: { uid: string; oui: boolean } | null = null;

/**
 * Le compte connecté voit les prix (même calcul que isEditor des règles). Sans réseau, un jeton
 * de plus d'une heure ne se relit pas : dernière réponse, sinon session gardée sur le téléphone.
 */
export async function voitPrix(): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) return false;
  try {
    const { claims: c } = await u.getIdTokenResult();
    const oui =
      c.role === "admin" ||
      c.role === "secretaire" ||
      (c.role === "ouvrier" && c.droitsSecretaire === true);
    connu = { uid: u.uid, oui };
    return oui;
  } catch (e) {
    if (connu?.uid === u.uid) return connu.oui;
    const s = await lire<{ uid: string; role: string }>("session");
    if (s?.uid !== u.uid) throw e;
    return s.role === "admin" || s.role === "secretaire";
  }
}

export const prixDuSnap = (d: { get(k: string): unknown }): Prix | null =>
  (d.get("prix") as Prix | undefined) ?? null;

/** Document avec ses prix (bureau) ; tel quel pour un technicien. */
export async function completerPrix(r: Report): Promise<Report> {
  if (!r.lignes.length || !(await voitPrix())) return r;
  return avecPrix(r, prixDuSnap(await getDoc(doc(db, PRIX, r.id))));
}

/** Documents lus une fois (archives) avec leurs prix (bureau). */
export async function completerPrixListe(
  docs: Report[],
  ...contraintes: QueryConstraint[]
): Promise<Report[]> {
  if (!(await voitPrix())) return docs;
  const s = await getDocs(query(collection(db, PRIX), ...contraintes));
  const prix = new Map(s.docs.map((d) => [d.id, prixDuSnap(d)]));
  return docs.map((d) => avecPrix(d, prix.get(d.id)));
}

/**
 * Suit des documents avec leurs prix (bureau). Rien n'est donné avant que les prix soient arrivés :
 * un prix absent s'afficherait à 0 et pourrait être enregistré ainsi.
 * `tous` : liste des 12 derniers mois (une seule lecture groupée) ; sinon document par document.
 */
export function suivreAvecPrix(
  ouvrir: (recevoir: (docs: Report[]) => void) => Unsubscribe,
  cb: (docs: Report[]) => void,
  onError: ErrorCallback | undefined,
  tous: boolean,
): Unsubscribe {
  let ferme = false;
  let docs: Report[] | null = null;
  let prixTous: Map<string, Prix | null> | null = null;
  const fins: Unsubscribe[] = [];
  const parDoc = new Map<string, { prix?: Prix | null }>();
  const emettre = () => {
    if (ferme || !docs) return;
    if (tous) {
      if (prixTous) cb(docs.map((d) => avecPrix(d, prixTous?.get(d.id))));
      return;
    }
    if (docs.some((d) => d.lignes.length && parDoc.get(d.id)?.prix === undefined))
      return;
    cb(docs.map((d) => avecPrix(d, parDoc.get(d.id)?.prix)));
  };
  voitPrix().then(
    (oui) => {
      if (ferme) return;
      if (!oui) {
        fins.push(ouvrir(cb));
        return;
      }
      if (tous)
        fins.push(
          onSnapshot(
            query(
              collection(db, PRIX),
              where("createdAt", ">=", debutEnDirect()),
            ),
            (s) => {
              prixTous = new Map(s.docs.map((d) => [d.id, prixDuSnap(d)]));
              emettre();
            },
            (e) => onError?.(e),
          ),
        );
      fins.push(
        ouvrir((recus) => {
          docs = recus;
          if (!tous)
            for (const d of recus) {
              if (!d.lignes.length || parDoc.has(d.id)) continue;
              const suivi: { prix?: Prix | null } = {};
              parDoc.set(d.id, suivi);
              fins.push(
                onSnapshot(
                  doc(db, PRIX, d.id),
                  (s) => {
                    suivi.prix = prixDuSnap(s);
                    emettre();
                  },
                  (e) => onError?.(e),
                ),
              );
            }
          emettre();
        }),
      );
    },
    (e) => {
      if (!ferme) onError?.(e);
    },
  );
  return () => {
    ferme = true;
    fins.forEach((f) => f());
  };
}
