/** Lecture et écriture de l'attestation ou du devis de la montre (décisions et droits : attestation.ts). */
import { randomBytes } from "node:crypto";

import {
  getFirestore,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
  type Transaction,
} from "firebase-admin/firestore";

import { cleModeleCR } from "../partage/compte-rendu-auto";
import type { Bpu, Contact, ModeleCompteRendu, Report, ReportLine, ReportVersion, WorkOrder } from "../partage/models";
import { formatNumeroDevis, NUMERO_DEVIS_MAX } from "../partage/numero-devis";
import { sansPrix } from "../partage/prix";
import { versionDuTechnicien } from "../partage/version-technicien";
import { docDe } from "../shared/chemins";
import {
  ancienneAGarder,
  autoDe,
  codesTrouves,
  courante,
  dejaRecue,
  devientAuteur,
  faitLe,
  modifier,
  nouveauDevis,
  nouvelle,
  Perimee,
  peutCreer,
  peutModifier,
  Refus,
  statutDuBon,
  suivreCodes,
  validation,
  versMontre,
  type AttestationMontre,
  type Genre,
  type Moi,
  type Recu,
} from "./attestation";

const dejaValidee = (devis = false) =>
  new Refus(
    devis
      ? "Devis déjà validé. Pour le modifier, ouvrez-le dans SPM sur l'iPhone."
      : "Déjà validée. Pour la modifier, ouvrez-la dans SPM sur l'iPhone.",
  );

type Reponse = AttestationMontre | { codes: ReturnType<typeof codesTrouves> };

const donnees = <T>(d: { id: string; data(): DocumentData | undefined }) => ({ ...d.data(), id: d.id }) as T;
const lire = async <T>(q: Query) => (await q.get()).docs.map((d) => donnees<T>(d));
/** Firestore refuse `undefined` ; aucun prix dans `reports` (lu par toute l'équipe) */
const propre = (o: object) => JSON.parse(JSON.stringify(sansPrix(o))) as DocumentData;

export async function traiter({ bonId, id, version, demande, genre: demandee, cle, le }: Recu, moi: Moi): Promise<Reponse> {
  const db = getFirestore();
  const genre: Genre = demandee ?? "attestation";
  const devis = genre === "devis";
  const chemin = docDe("workOrders", bonId);
  if (!chemin) throw new Refus("Bon introuvable.");
  const refBon = db.doc(chemin);
  const refDocs = db.collection("reports").where("workOrderId", "==", bonId);

  const bonDe = (s: { exists: boolean; id: string; data(): DocumentData | undefined }) => {
    const w = s.exists ? donnees<WorkOrder>(s) : null;
    if (!w || !peutCreer(w, moi)) throw new Refus("Vous n'êtes pas prévu sur ce bon.");
    return w;
  };
  const bpus = () => lire<Bpu>(db.collection("bpu"));
  const vierge = async (w: WorkOrder, docs: Report[], now: number) => {
    const [contacts, tarifs] = await Promise.all([
      lire<Contact>(db.collection("contacts").where("cat", "in", ["Résidences", "Locataires", "Gestionnaires"])),
      bpus(),
    ]);
    if (devis) return nouveauDevis(w, docs, contacts, tarifs, moi, now, faitLe(le, now));
    const r = nouvelle(w, docs, contacts, tarifs, moi, now);
    // Codes repris du devis : le compte-rendu est déjà prêt
    return { ...r, travauxRealises: autoDe(r, await modeleCR((d) => d.get(), r.bailleur, r.lignes)) };
  };
  const bpuDe = async (r: Pick<Report, "bpuId">) => {
    const c = docDe("bpu", r.bpuId);
    const s = c ? await db.doc(c).get() : null;
    return s?.exists ? donnees<Bpu>(s) : null;
  };
  // Technicien : son attestation telle qu'il l'a validée, jamais ce que le bureau a changé ensuite
  // (comme dans l'appli, lib/version-technicien)
  const saVersion = async (r: Report | null, get: (q: Query) => Promise<QuerySnapshot>) => {
    if (!r || moi.role !== "ouvrier") return null;
    const q = db.collection("reports").doc(r.id).collection("versions")
      .where("savedBy", "==", moi.uid).where("motif", "==", "validation");
    return versionDuTechnicien(r, moi.uid, (await get(q)).docs.map((d) => donnees<ReportVersion>(d)));
  };

  // Lecture seule
  const w = bonDe(await refBon.get());
  const docs = await lire<Report>(refDocs);
  const now = Date.now();
  const la = courante(docs, w, moi, now, id, genre);
  const depart = la ?? (await vierge(w, docs, now));
  const vue = await saVersion(la, (q) => q.get());
  if (la && vue && demande.type === "ouvrir") return versMontre(vue, la.id);
  if (demande.type === "ouvrir") return versMontre(depart, la?.id ?? "");
  if (demande.type === "chercher") return { codes: codesTrouves(await bpuDe(depart), demande.mots) };
  if (vue) throw dejaValidee();

  // Déjà enregistrée, mais la réponse s'était perdue en route : jamais deux fois
  if (la && dejaRecue(la, cle, version)) return versMontre(la, la.id);
  // Écriture : tout est relu et revérifié dans la transaction
  if ((la?.id ?? "") !== id) throw new Perimee();
  const bpu = demande.type === "code" ? await bpuDe(depart) : null;
  const hasard = randomBytes(4).toString("hex");
  return db.runTransaction(async (t) => {
    const bon = bonDe(await t.get(refBon));
    const actuels = (await t.get(refDocs)).docs.map((d) => donnees<Report>(d));
    const courant = courante(actuels, bon, moi, now, id, genre);
    if (await saVersion(courant, (q) => t.get(q))) throw dejaValidee();
    if (courant && dejaRecue(courant, cle, version)) return versMontre(courant, courant.id);
    if ((courant?.id ?? "") !== id || (courant && courant.updatedAt !== version)) throw new Perimee();
    if (courant && !peutModifier(courant, bon, moi, genre)) throw dejaValidee(devis);
    const ref = courant ? db.collection("reports").doc(courant.id) : db.collection("reports").doc();
    // N° de devis : lu avant toute écriture, donné une seule fois (services/compteurs.ts de l'appli)
    const compteur = db.doc("compteurs/devis");
    const n = devis && !courant?.numeroDevis?.trim() ? ((await t.get(compteur)).get("prochain") as unknown) : null;
    const numero =
      typeof n === "number" && n <= NUMERO_DEVIS_MAX ? { numeroDevis: formatNumeroDevis(n), numeroDevisN: n } : {};
    const compter = (updatedAt: number) => {
      if (typeof n === "number" && numero.numeroDevis)
        t.update(compteur, { prochain: n + 1, dernierDevis: ref.id, updatedBy: moi.uid, updatedAt });
    };
    const avant: Report = { ...(courant ?? { ...depart, id: ref.id }), ...numero };
    const quand = Math.max(now, avant.updatedAt + 1);
    const signe = { updatedAt: quand, updatedBy: moi.uid, ...(cle ? { montreCle: cle, montreLe: quand } : {}) };

    if (demande.type === "valider") {
      const versions = ref.collection("versions");
      const patch = { ...numero, ...validation(avant, moi, quand, versions.doc().id), ...signe };
      const { id: _id, ...data } = { ...avant, ...patch };
      void _id;
      // Devis : pas de versionValidee, chaque validation garde la sienne
      garderVersion(t, patch.versionValidee ? versions.doc(patch.versionValidee) : versions.doc(), ref.id, data, "validation", moi, quand);
      if (courant) t.update(ref, propre(patch));
      else t.set(ref, propre(data));
      compter(quand);
      const statut = devis ? null : statutDuBon(bon, avant);
      if (statut) t.update(refBon, { status: statut, updatedAt: quand, updatedBy: moi.uid });
      return versMontre({ ...avant, ...patch }, ref.id);
    }

    let patch = modifier(avant, ref.id, demande, bpu, moi, quand, hasard, faitLe(le, quand));
    if (!devis && (patch.lignes || patch.etatIntervention || patch.resteAFaire !== undefined)) {
      const modele = (l: ReportLine[]) => modeleCR((d) => t.get(d), avant.bailleur, l);
      patch = suivreCodes(avant, patch, {
        avant: await modele(avant.lignes),
        apres: await modele(patch.lignes ?? avant.lignes),
      });
    }
    // Brouillon d'une autre personne : gardé avant la première modification d'ici
    const dUnAutre = devis ? (courant?.updatedBy ?? courant?.authorId) !== moi.uid : !!courant && ancienneAGarder(courant, moi.uid);
    if (courant && dUnAutre) {
      const { id: _id, ...data } = courant;
      void _id;
      garderVersion(t, ref.collection("versions").doc(), ref.id, data, "avant_modification", moi, quand);
    }
    if (courant) patch = { ...patch, ...devientAuteur(courant, moi.uid) };
    patch = { ...patch, ...numero };
    const apres: Report = { ...avant, ...patch, ...signe };
    if (courant) t.update(ref, propre({ ...patch, ...signe }));
    else {
      const { id: _id, ...data } = apres;
      void _id;
      t.set(ref, propre(data));
    }
    compter(quand);
    return versMontre(apres, ref.id);
  });
}

async function modeleCR(
  lireDoc: (d: DocumentReference) => Promise<DocumentSnapshot>,
  bailleur: string,
  lignes: ReportLine[],
): Promise<ModeleCompteRendu | null> {
  const c = docDe("modelesCompteRendu", cleModeleCR(bailleur, lignes)?.id);
  const s = c ? await lireDoc(getFirestore().doc(c)) : null;
  return s?.exists ? donnees<ModeleCompteRendu>(s) : null;
}

/** Historique du document (reports/{id}/versions), comme addReportVersion de l'appli */
function garderVersion(
  t: Transaction,
  ref: DocumentReference,
  reportId: string,
  data: Omit<Report, "id">,
  motif: "validation" | "avant_modification",
  moi: Moi,
  savedAt: number,
) {
  t.set(ref, {
    reportId,
    data: propre(data),
    motif,
    savedAt,
    savedBy: moi.uid,
    savedByNom: moi.nom,
  });
}
