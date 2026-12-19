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
import { cheminSous } from "../shared/chemins";
import { ModifieEntreTemps, type Depot, type Plage, type Signalement } from "./depot";

const lire = <T>(q: Query) =>
  q.get().then((s) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T));

const sansUndefined = <T extends object>(o: T): T =>
  JSON.parse(JSON.stringify(o)) as T;

const FERMES = ["facture", "paye", "annule"];

/** Taille max d'une photo envoyée à Claude (le résultat d'un outil est limité). */
const LARGEUR_PHOTO = 1024;

/**
 * Écriture en transaction : si le document a changé depuis la lecture (`version` =
 * updatedAt lu), rien n'est écrit (deux personnes en même temps : la personne revoit
 * l'aperçu).
 */
async function majVerifiee(chemin: string, patch: object, version?: number): Promise<void> {
  const db = getFirestore();
  const ref = db.doc(chemin);
  if (version === undefined) {
    await ref.update(patch as Record<string, unknown>);
    return;
  }
  await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if ((s.get("updatedAt") ?? 0) !== version) throw new ModifieEntreTemps();
    t.update(ref, patch as Record<string, unknown>);
  });
}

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
    async absences(du, au, avecMotif) {
      // Absences qui finissent après « du » ; le filtre « commence avant au » est fait ici
      const l = (await lire<Absence>(db.collection("absences").where("au", ">=", du))).filter((a) => a.du <= au);
      if (!avecMotif || !l.length) return l;
      // Motif seulement pour le bureau (absencesPrive : même id)
      const prives = await db.getAll(...l.map((a) => db.collection("absencesPrive").doc(a.id)));
      const motifs = new Map(prives.map((s) => [s.id, s.get("motif") as Absence["motif"]]));
      return l.map((a) => ({ ...a, motif: motifs.get(a.id) }));
    },
    async bonsOuverts(limite) {
      const l = await lire<WorkOrder>(
        db.collection("workOrders").orderBy("updatedAt", "desc").limit(limite),
      );
      return l.filter((w) => !FERMES.includes(w.status));
    },
    bonsParNumero(numero) {
      return lire<WorkOrder>(db.collection("workOrders").where("numeroBon", "==", numero.trim()).limit(5));
    },
    async bon(id) {
      const s = await db.doc(`workOrders/${id}`).get();
      return s.exists ? ({ ...(s.data() as object), id: s.id } as WorkOrder) : null;
    },
    majBon(id, patch, version) {
      return majVerifiee(`workOrders/${id}`, sansUndefined(patch), version);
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
    majDocument(id, patch, version) {
      return majVerifiee(`reports/${id}`, sansUndefined(patch), version);
    },
    signalements(limite) {
      return lire<Signalement>(db.collection("retours").orderBy("createdAt", "desc").limit(limite));
    },
    async signalement(id) {
      const s = await db.doc(`retours/${id}`).get();
      return s.exists ? ({ ...(s.data() as object), id: s.id } as Signalement) : null;
    },
    async majSignalement(id, patch) {
      await db.doc(`retours/${id}`).update(sansUndefined(patch));
    },
    async photo(path) {
      // Jamais un autre dossier que les photos des documents et les captures des signalements
      // (l'appelant vérifie le document ou l'auteur du signalement)
      if (!cheminSous(path, "reports/") && !cheminSous(path, "retours/")) return null;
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
