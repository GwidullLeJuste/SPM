/** Accès Firestore / Storage du connecteur (Admin SDK : les droits sont vérifiés dans outils.ts). */
import { getFirestore, type DocumentSnapshot, type Query, type Transaction } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

import type {
  Absence,
  AppUser,
  Bpu,
  Evenement,
  Report,
  WorkOrder,
} from "../partage/models";
import { bpuAvecPrix, prixDesLignes, sansPrix, type Prix } from "../partage/prix";
import { documentAvecPrix } from "../prix";
import { formatNumeroDevis, NUMERO_DEVIS_MAX } from "../partage/numero-devis";
import { cheminSous, docDe } from "../shared/chemins";
import { ModifieEntreTemps, type Depot, type Plage, type Signalement } from "./depot";

const lire = <T>(q: Query) =>
  q.get().then((s) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T));

const sansUndefined = <T extends object>(o: T): T =>
  JSON.parse(JSON.stringify(o)) as T;

const FERMES = ["facture", "paye", "annule"];

/** Taille max d'une photo envoyée à Claude (le résultat d'un outil est limité). */
const LARGEUR_PHOTO = 1024;

/** Id reçu d'un outil : jamais un chemin vers un autre document (« id/versions/x ») */
function chemin(collection: string, id: string): string {
  const c = docDe(collection, id);
  if (!c) throw new Error(`Identifiant invalide : ${String(id).slice(0, 80)}`);
  return c;
}

async function lireDoc<T>(collection: string, id: string): Promise<T | null> {
  const c = docDe(collection, id);
  if (!c) return null;
  const s = await getFirestore().doc(c).get();
  return s.exists ? ({ ...(s.data() as object), id: s.id } as T) : null;
}

/**
 * Écriture en transaction : si le document a changé depuis la lecture (`version` =
 * updatedAt lu), rien n'est écrit (deux personnes en même temps : la personne revoit
 * l'aperçu).
 */
async function majVerifiee(
  collection: string,
  id: string,
  patch: object,
  version?: number,
  /** Autres écritures de la même transaction (prix) */
  aussi?: (t: Transaction, s: DocumentSnapshot) => Promise<void>,
): Promise<void> {
  const db = getFirestore();
  const ref = db.doc(chemin(collection, id));
  await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (version !== undefined && (s.get("updatedAt") ?? 0) !== version) throw new ModifieEntreTemps();
    // D'abord : une transaction lit tout avant d'écrire
    await aussi?.(t, s);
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
    bon(id) {
      return lireDoc<WorkOrder>("workOrders", id);
    },
    majBon(id, patch, version) {
      return majVerifiee("workOrders", id, sansUndefined(patch), version);
    },
    async creerBon(data) {
      const ref = db.collection("workOrders").doc();
      await ref.set(sansUndefined(data));
      return ref.id;
    },
    // Prix rangés à part (bpuPrix, reportsPrix) : outils.ts ne les montre qu'au bureau
    async bpus() {
      const [bpus, prix] = await Promise.all([
        lire<Bpu>(db.collection("bpu")),
        lire<{ id: string; prix?: Prix }>(db.collection("bpuPrix")),
      ]);
      const parId = new Map(prix.map((p) => [p.id, p.prix]));
      return bpus.map((b) => bpuAvecPrix(b, parId.get(b.id)));
    },
    async documentsDuBon(workOrderId) {
      const l = await lire<Report>(db.collection("reports").where("workOrderId", "==", workOrderId));
      return Promise.all(l.map((r) => documentAvecPrix(r.id, r)));
    },
    async document(id) {
      const r = await lireDoc<Report>("reports", id);
      return r && documentAvecPrix(r.id, r);
    },
    async creerDocument(data) {
      const ref = db.collection("reports").doc();
      const compteur = db.doc("compteurs/devis");
      await db.runTransaction(async (t) => {
        // Même numérotation que l'appli (services/compteurs.ts, règle avanceDeUn)
        const n = data.type === "devis" ? ((await t.get(compteur)).get("prochain") as unknown) : null;
        const numero =
          typeof n === "number" && n <= NUMERO_DEVIS_MAX ? { numeroDevis: formatNumeroDevis(n), numeroDevisN: n } : null;
        t.set(ref, { ...sansPrix(sansUndefined(data)), ...numero });
        t.set(db.collection("reportsPrix").doc(ref.id), { prix: prixDesLignes(data.lignes), createdAt: data.createdAt });
        if (numero)
          t.update(compteur, {
            prochain: numero.numeroDevisN + 1,
            dernierDevis: ref.id,
            updatedBy: data.authorId,
            updatedAt: Date.now(),
          });
      });
      return ref.id;
    },
    majDocument(id, patch, version, garderPrix) {
      return majVerifiee("reports", id, sansPrix(sansUndefined(patch)), version, async (t, s) => {
        if (!patch.lignes) return;
        const ref = db.collection("reportsPrix").doc(id);
        let prix = prixDesLignes(patch.lignes);
        if (garderPrix) {
          const poses = (await t.get(ref)).get("prix") as Prix | undefined;
          prix = { ...prix, ...poses };
        }
        t.set(ref, { prix, createdAt: s.get("createdAt") ?? 0 });
      });
    },
    signalements(limite) {
      return lire<Signalement>(db.collection("retours").orderBy("createdAt", "desc").limit(limite));
    },
    signalement(id) {
      return lireDoc<Signalement>("retours", id);
    },
    async majSignalement(id, patch) {
      await db.doc(chemin("retours", id)).update(sansUndefined(patch));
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
