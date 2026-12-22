/**
 * Télé du bureau (Apple TV, Android TV) : planning du jour, en lecture seule. La télé n'a
 * aucun compte : elle garde une clé secrète tirée par elle, montre le code qui en est
 * déduit, et un administrateur l'associe depuis son téléphone.
 *   tvPlanning({ cle })   -> { associee: false, code } | { associee: true, jour, colonnes }
 *   tvAssocier({ code })  -> { ok }   administrateur actif
 *   tvRetirer()           -> { ok }   administrateur actif : toutes les télés
 * Collection tv/{code} : serveur seulement (règle par défaut de firestore.rules).
 */
import { getFirestore, type Query } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";

import { fenetre } from "../montre/regles";
import type { Evenement, WorkOrder } from "../partage/models";
import { exigerAdminActif } from "../users/compte-actif";
import { codeDe, planningTv } from "./planning";

const lire = <T>(q: Query) => q.get().then((s) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T));

export const tvPlanning = onCall({ maxInstances: 2 }, async (req) => {
  const cle = (req.data as { cle?: unknown } | null)?.cle;
  if (typeof cle !== "string" || !/^[A-Za-z0-9_-]{40,128}$/.test(cle))
    throw new HttpsError("invalid-argument", "Clé refusée.");
  const code = codeDe(cle);
  const db = getFirestore();
  if (!(await db.doc(`tv/${code}`).get()).exists) return { associee: false, code };
  const now = Date.now();
  const { debut } = fenetre(now);
  const duJour = <T>(col: string) =>
    lire<T>(db.collection(col).where("rdv.start", ">=", debut).where("rdv.start", "<", debut + 86_400_000).limit(200));
  const [bons, evenements, users] = await Promise.all([
    duJour<WorkOrder>("workOrders"),
    duJour<Evenement>("evenements"),
    db.collection("users").select("displayName").get(),
  ]);
  const noms = new Map(users.docs.map((d) => [d.id, String(d.get("displayName") ?? "")]));
  const jour = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(now);
  return { associee: true, jour, colonnes: planningTv(bons, evenements, noms) };
});

export const tvAssocier = onCall(async (req): Promise<{ ok: true }> => {
  const uid = await exigerAdminActif(req);
  const code = String((req.data as { code?: unknown } | null)?.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z2-9]{16}$/.test(code)) throw new HttpsError("invalid-argument", "Le code de la télé a 16 caractères.");
  await getFirestore().doc(`tv/${code}`).set({ par: uid, le: Date.now() });
  return { ok: true };
});

export const tvRetirer = onCall(async (req): Promise<{ ok: true }> => {
  await exigerAdminActif(req);
  const db = getFirestore();
  const lot = db.batch();
  (await db.collection("tv").limit(400).get()).docs.forEach((d) => lot.delete(d.ref));
  await lot.commit();
  return { ok: true };
});
