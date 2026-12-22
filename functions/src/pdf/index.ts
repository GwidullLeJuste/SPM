/**
 * genererPdfDocument : le serveur fait le PDF officiel de chaque attestation / devis validé
 * (web comme téléphone), le range dans Storage sous reports/{id}/<même nom que le téléphone>.pdf
 * et pose pdfPath ; la copie Drive (drive/) le reprend et remplace le fichier Drive existant.
 *
 *  - Refait seulement si les champs qui changent le PDF ont changé (decision.ts).
 *  - pdfServeur/{id} : empreinte du dernier PDF fait ; pdfCompteurs/{jour} : PDF du jour
 *    (200 au plus, et 40 par compte dans `comptes.<uid>` ; avertissement dans les journaux au-delà). Collections fermées aux règles
 *    (aucune règle : refusées aux clients), écrites par le serveur seul.
 *  - Une instance, un événement à la fois : pas de rendu en double ni de course.
 *  - L'écriture de pdfPath ne change pas l'empreinte : jamais de boucle.
 */
import { FieldPath, FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions/v2";
import { onDocumentWrittenWithAuthContext } from "firebase-functions/v2/firestore";
import { onObjectFinalized } from "firebase-functions/v2/storage";

import { isTransientError, todayIso } from "../drive/naming";
import { htmlDuDocument, IMAGE_MAX, versDataUri, type LecteurFichiers } from "./contenu";
import { documentAvecPrix } from "../prix";
import { estFinal, photoTardive, type DocPdf, type Marqueur } from "./decision";
import { htmlVersPdf } from "./rendu";
import { traiterDocument, type DepsPdf } from "./traitement";

const MARQUEURS = "pdfServeur";
const COMPTEURS = "pdfCompteurs";
/** Événement relancé trop ancien : abandonné */
const AGE_MAX_MS = 60 * 60 * 1000;

function lecteur(): LecteurFichiers {
  const bucket = getStorage().bucket();
  const db = getFirestore();
  return {
    async image(path) {
      const f = bucket.file(path);
      try {
        const [meta] = await f.getMetadata();
        const taille = Number(meta.size ?? 0);
        if (!(taille > 0) || taille > IMAGE_MAX) return null;
        const [octets] = await f.download();
        return versDataUri(meta.contentType, taille, octets);
      } catch (err) {
        if ((err as { code?: unknown }).code === 404) return null;
        throw err;
      }
    },
    async entreprise() {
      const s = await db.collection("parametres").doc("entreprise").get();
      return s.exists ? (s.data() as Record<string, never>) : null;
    },
    async nomUtilisateur(uid) {
      const s = await db.collection("users").doc(uid).get();
      const n = s.get("displayName");
      return typeof n === "string" && n.trim() ? n.trim() : null;
    },
  };
}

function dependances(): DepsPdf {
  const db = getFirestore();
  const bucket = getStorage().bucket();
  return {
    jour: todayIso(),
    async lireDoc(id) {
      const s = await db.collection("reports").doc(id).get();
      return s.exists ? documentAvecPrix(id, s.data() as DocPdf) : null;
    },
    transaction: (id, jour, compte, decider) =>
      db.runTransaction(async (tx) => {
        const refJour = db.collection(COMPTEURS).doc(jour);
        const refMarqueur = db.collection(MARQUEURS).doc(id);
        const marqueur = ((await tx.get(refMarqueur)).data() ?? null) as Marqueur;
        const jourSnap = await tx.get(refJour);
        const faits = jourSnap.get("faits") as number | undefined;
        const faitsDuCompte = jourSnap.get(new FieldPath("comptes", compte)) as number | undefined;
        const r = decider(marqueur, faits, faitsDuCompte);
        if (r.faire) tx.set(refMarqueur, { essai: r.essai, debut: Date.now() }, { merge: true });
        if (r.faire && r.compter)
          tx.set(
            refJour,
            { faits: FieldValue.increment(1), comptes: { [compte]: FieldValue.increment(1) }, le: Date.now() },
            { merge: true },
          );
        return r;
      }),
    html: (id, doc) =>
      htmlDuDocument(id, doc, { ...lecteur(), avertir: (m) => logger.warn(`genererPdfDocument : ${m}`, { id }) }),
    rendre: htmlVersPdf,
    async ecrirePdf(chemin, pdf) {
      await bucket.file(chemin).save(pdf, {
        contentType: "application/pdf",
        resumable: false,
        metadata: { cacheControl: "private, no-cache" },
      });
    },
    async poserChemin(id, chemin) {
      await db.collection("reports").doc(id).update({ pdfPath: chemin });
    },
    async poserMarqueur(id, m) {
      await db.collection(MARQUEURS).doc(id).set(m);
    },
    log: { info: (m, d) => logger.info(m, d), warn: (m, d) => logger.warn(m, d) },
  };
}

export const genererPdfDocument = onDocumentWrittenWithAuthContext(
  {
    document: "reports/{id}",
    memory: "2GiB",
    cpu: 1,
    timeoutSeconds: 120,
    maxInstances: 1,
    concurrency: 1,
    retry: true,
  },
  async (event) => {
    const id = event.params.id;
    const age = Date.now() - Date.parse(event.time);
    if (Number.isFinite(age) && age > AGE_MAX_MS) {
      logger.error("genererPdfDocument : événement trop ancien, abandon", { id });
      return;
    }
    const avant = event.data?.before?.exists ? (event.data.before.data() as DocPdf) : null;
    const apres = event.data?.after?.exists ? (event.data.after.data() as DocPdf) : null;
    if (!estFinal(apres)) return; // brouillon : rien à lire
    try {
      // Compte de l'appli qui a écrit (contexte du serveur, jamais un champ du document)
      const compte = String(event.authType) === "app_user" && event.authId ? event.authId : "serveur";
      // Photo arrivée en retard : sur le compte de l'auteur, pas sur la part commune du serveur
      const tardive = avant && avant.photosArriveesLe !== apres.photosArriveesLe && apres.authorId;
      await traiterDocument(dependances(), id, avant, apres, tardive || compte);
    } catch (err) {
      const info = { id, error: err instanceof Error ? err.message : String(err) };
      if (isTransientError(err)) {
        logger.warn("genererPdfDocument : erreur transitoire, nouvel essai", info);
        throw err;
      }
      logger.error("genererPdfDocument : échec (non relancé)", info);
    }
  },
);

/**
 * Photo arrivée après le PDF officiel : `photosArriveesLe` change l'empreinte du document, ce qui
 * relance genererPdfDocument (une seule fois si plusieurs photos arrivent ensemble).
 */
export const refairePdfPhotoTardive = onObjectFinalized({ memory: "256MiB", retry: true }, async (event) => {
  const chemin = event.data.name ?? "";
  const id = /^reports\/([^/]+)\/photos\//.exec(chemin)?.[1];
  if (!id) return;
  const db = getFirestore();
  const ref = db.collection("reports").doc(id);
  const arriveeLe = Date.parse(String(event.data.timeCreated ?? event.time));
  await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as DocPdf | undefined;
    const m = (await tx.get(db.collection(MARQUEURS).doc(id))).data() as Marqueur | undefined;
    if (photoTardive(d ?? null, m ?? null, chemin, arriveeLe)) tx.update(ref, { photosArriveesLe: arriveeLe });
  });
});
