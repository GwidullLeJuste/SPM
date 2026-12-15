/** Accès Firestore / Storage du connecteur (Admin SDK : les droits sont vérifiés dans outils.ts). */
import { getFirestore, type Query } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

import type {
  Absence,
  AppUser,
  Bpu,
  Evenement,
  Report,
  WorkOrder,
} from "../partage/models";
import type { Depot, Plage } from "./depot";

const lire = <T>(q: Query) =>
  q.get().then((s) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T));

const sansUndefined = <T extends object>(o: T): T =>
  JSON.parse(JSON.stringify(o)) as T;

const FERMES = ["facture", "paye", "annule"];

/** Taille max d'une photo envoyée à Claude (le résultat d'un outil est limité). */
const LARGEUR_PHOTO = 1024;

export function depotFirestore(): Depot {
  const db = getFirestore();
  return {
    async utilisateurs() {
      const s = await db.collection("users").get();
      return s.docs.map((d) => ({ ...(d.data() as object), uid: d.id }) as AppUser);
    },
    bonsDansPlage({ debut, fin }: Plage) {
      return lire<WorkOrder>(
        db
          .collection("workOrders")
          .where("rdv.start", ">=", debut)
          .where("rdv.start", "<", fin)
          .orderBy("rdv.start", "asc"),
      );
    },
    evenementsDansPlage({ debut, fin }: Plage) {
      return lire<Evenement>(
        db
          .collection("evenements")
          .where("rdv.start", ">=", debut)
          .where("rdv.start", "<", fin)
          .orderBy("rdv.start", "asc"),
      );
    },
    async absences(du, au) {
      // Absences qui finissent après « du » ; le filtre « commence avant au » est fait ici
      const l = await lire<Absence>(db.collection("absences").where("au", ">=", du));
      return l.filter((a) => a.du <= au);
    },
    async bonsOuverts(limite) {
      const l = await lire<WorkOrder>(
        db.collection("workOrders").orderBy("updatedAt", "desc").limit(limite),
      );
      return l.filter((w) => !FERMES.includes(w.status));
    },
    async bonParNumero(numero) {
      const l = await lire<WorkOrder>(
        db.collection("workOrders").where("numeroBon", "==", numero.trim()).limit(1),
      );
      return l[0] ?? null;
    },
    async bon(id) {
      const s = await db.doc(`workOrders/${id}`).get();
      return s.exists ? ({ ...(s.data() as object), id: s.id } as WorkOrder) : null;
    },
    async majBon(id, patch) {
      await db.doc(`workOrders/${id}`).update(sansUndefined(patch));
    },
    async creerBon(data) {
      const ref = db.collection("workOrders").doc();
      await ref.set(sansUndefined(data));
      return ref.id;
    },
    bpus() {
      return lire<Bpu>(db.collection("bpu"));
    },
    documentsDuBon(workOrderId) {
      return lire<Report>(db.collection("reports").where("workOrderId", "==", workOrderId));
    },
    async document(id) {
      const s = await db.doc(`reports/${id}`).get();
      return s.exists ? ({ ...(s.data() as object), id: s.id } as Report) : null;
    },
    async creerDocument(data) {
      const ref = db.collection("reports").doc();
      await ref.set(sansUndefined(data));
      return ref.id;
    },
    async majDocument(id, patch) {
      await db.doc(`reports/${id}`).update(sansUndefined(patch));
    },
    async photo(path) {
      const f = getStorage().bucket().file(path);
      const [existe] = await f.exists();
      if (!existe) return null;
      const [octets] = await f.download();
      const sharp = (await import("sharp")).default;
      const jpeg = await sharp(octets)
        .rotate()
        .resize({ width: LARGEUR_PHOTO, height: LARGEUR_PHOTO, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 70 })
        .toBuffer();
      return { mimeType: "image/jpeg", base64: jpeg.toString("base64") };
    },
  };
}
