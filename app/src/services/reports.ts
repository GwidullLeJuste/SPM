/**
 * Accès Firestore aux attestations / devis (collection reports).
 */
import { normaliserDocument } from "@/lib/donnees-sures";
import {
  collection,
  doc,
  type DocumentData,
  type DocumentSnapshot,
  type FirestoreError,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import { debutEnDirect } from "@/lib/archives";
import { toIsoDate, todayIso } from "@/lib/dates";
import { computeTotals } from "@/lib/format";
import type {
  ExtractedFields,
  Report,
  ReportType,
  ReportVersion,
  WorkOrder,
} from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

export const REPORTS = "reports";

export const DEFAULT_TAUX_TVA = 10;

/** Brouillon / données de création (sans id). */
export type ReportDraft = Omit<Report, "id">;

/** Champs modifiables (les champs Drive sont réservés aux Cloud Functions). */
export type ReportPatch = Partial<
  Omit<
    Report,
    | "id"
    | "createdAt"
    | "updatedAt"
    | "authorId"
    | "driveFileId"
    | "driveFileUrl"
  >
>;

export function reportFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Report {
  return normaliserDocument(snap.data(), snap.id);
}

/**
 * Attestations / devis, les plus récents d'abord.
 * Filtres optionnels : type et/ou bon de travaux.
 */
export function subscribeReports(
  filter: { type?: ReportType; workOrderId?: string },
  cb: (reports: Report[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const constraints: QueryConstraint[] = [];
  // Index composites disponibles : (workOrderId, createdAt desc) et (type, createdAt desc).
  if (filter.workOrderId)
    constraints.push(where("workOrderId", "==", filter.workOrderId));
  else {
    if (filter.type) constraints.push(where("type", "==", filter.type));
    // Sans bon précis : les 12 derniers mois seulement (le reste : getArchivesReports)
    constraints.push(where("createdAt", ">=", debutEnDirect()));
  }
  constraints.push(orderBy("createdAt", "desc"));
  return onSnapshot(
    query(collection(db, REPORTS), ...constraints),
    (snap) => {
      let list = snap.docs.map(reportFromSnapshot);
      if (filter.workOrderId && filter.type)
        list = list.filter((r) => r.type === filter.type);
      cb(list);
    },
    (e: FirestoreError) => onError?.(e),
  );
}

/** Documents de plus de 12 mois (archives), lus une fois à la demande, les plus récents d'abord. */
export async function getArchivesReports(type?: ReportType): Promise<Report[]> {
  const c: QueryConstraint[] = [];
  if (type) c.push(where("type", "==", type));
  c.push(
    where("createdAt", "<", debutEnDirect()),
    orderBy("createdAt", "desc"),
  );
  const snap = await getDocs(query(collection(db, REPORTS), ...c));
  return snap.docs.map(reportFromSnapshot);
}

/** Un document en temps réel ; `null` s'il n'existe pas. */
export function subscribeReport(
  id: string,
  cb: (report: Report | null) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    doc(db, REPORTS, id),
    (snap) => cb(snap.exists() ? reportFromSnapshot(snap) : null),
    (e: FirestoreError) => onError?.(e),
  );
}

export async function getReport(id: string): Promise<Report | null> {
  const snap = await getDoc(doc(db, REPORTS, id));
  return snap.exists() ? reportFromSnapshot(snap) : null;
}

/** Crée un document ; totaux recalculés depuis les lignes. Retourne l'id. */
export async function createReport(
  draft: ReportDraft | Omit<ReportDraft, "createdAt" | "updatedAt">,
): Promise<string> {
  const now = Date.now();
  const ref = doc(collection(db, REPORTS));
  const { totalHT, totalTTC } = computeTotals(draft.lignes, draft.tauxTVA);
  const data: ReportDraft = {
    ...draft,
    authorId: draft.authorId || requireUid(),
    totalHT,
    totalTTC,
    createdAt: now,
    updatedAt: now,
  };
  await ecrireDoc({
    type: "set",
    chemin: `${REPORTS}/${ref.id}`,
    data: stripUndefined(data),
  });
  return ref.id;
}

/**
 * Met à jour un document (+ updatedAt). Si `lignes` ou `tauxTVA` changent,
 * les totaux sont recalculés (lecture du document si l'un des deux manque).
 */
export async function updateReport(
  id: string,
  patch: ReportPatch,
  /**
   * Valeurs d'avant pour les champs du patch : un champ changé ailleurs entre-temps n'est
   * pas écrasé, la version d'ici est gardée dans l'historique (voir lib/conflits).
   */
  verif?: {
    garde: Partial<Record<keyof ReportPatch, unknown>>;
    by: { uid: string; nom: string };
  },
): Promise<void> {
  // Qui a modifié : les autres appareils qui ont le document ouvert se mettent à jour
  const data: Record<string, unknown> = {
    ...patch,
    updatedAt: Date.now(),
    updatedBy: requireUid(),
  };
  const avecTotaux = patch.lignes !== undefined || patch.tauxTVA !== undefined;
  if (avecTotaux) {
    let lignes = patch.lignes;
    let taux = patch.tauxTVA;
    if (lignes === undefined || taux === undefined) {
      const current = await getReport(id).catch(() => null);
      lignes ??= current?.lignes;
      taux ??= current?.tauxTVA;
    }
    // Totaux provisoires (affichés tout de suite) ; sans le document (pas de réseau),
    // aucun taux par défaut : le serveur les calcule. Dans tous les cas, ils sont
    // recalculés à l'envoi (transaction) avec les lignes et le taux enregistrés.
    if (lignes !== undefined && typeof taux === "number") {
      const { totalHT, totalTTC } = computeTotals(lignes, taux);
      data.totalHT = totalHT;
      data.totalTTC = totalTTC;
    }
  }
  await ecrireDoc({
    type: "update",
    chemin: `${REPORTS}/${id}`,
    data: stripUndefined(data),
    ...(avecTotaux ? { totaux: true } : {}),
    ...(verif
      ? {
          garde: { ...verif.garde } as Record<string, unknown>,
          perdu: verif.by,
        }
      : {}),
  });
}

/**
 * Supprime un brouillon d'attestation ou de devis (l'auteur, l'intervenant, le patron ou une
 * secrétaire). Le n° d'un devis supprimé n'est jamais repris.
 * Les fichiers déjà envoyés (photos, signatures) restent dans Storage.
 */
export async function deleteReport(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${REPORTS}/${id}` });
}

/**
 * Brouillon pré-rempli à partir d'un bon (non enregistré : passer à createReport).
 * dateIntervention = date du RDV s'il existe, sinon aujourd'hui.
 */
export function reportFromWorkOrder(
  wo: WorkOrder,
  type: ReportType,
  authorId: string,
): ReportDraft {
  const now = Date.now();
  return {
    type,
    workOrderId: wo.id,
    numeroBon: wo.numeroBon,
    bailleur: wo.bailleur,
    residence: wo.residence,
    adresse: { ...wo.adresse },
    lieuType: wo.lieuType,
    locataire: wo.locataire ? { ...wo.locataire } : null,
    objet: wo.objet,
    dateIntervention: wo.rdv ? toIsoDate(wo.rdv.start) : todayIso(),
    constat: "",
    travauxRealises: "",
    lignes: [],
    tauxTVA: DEFAULT_TAUX_TVA,
    totalHT: 0,
    totalTTC: 0,
    photoPaths: [],
    status: "brouillon",
    authorId,
    createdAt: now,
    updatedAt: now,
  };
}

/** Brouillon pré-rempli à partir de champs extraits d'un PDF / d'une photo (sans bon lié). */
export function reportFromExtracted(
  fields: ExtractedFields,
  type: ReportType,
  authorId: string,
): ReportDraft {
  const now = Date.now();
  const locataire = fields.locataire ? { ...fields.locataire } : null;
  return {
    type,
    workOrderId: null,
    numeroBon: fields.numeroBon ?? "",
    bailleur: fields.bailleur ?? "",
    residence: fields.residence ?? "",
    adresse: {
      rue: fields.adresse?.rue ?? "",
      ville: fields.adresse?.ville ?? "",
      ...(fields.adresse?.codePostal
        ? { codePostal: fields.adresse.codePostal }
        : {}),
    },
    lieuType:
      fields.lieuType ??
      (fields.locataire === null ? "logement_vide" : "logement_occupe"),
    locataire,
    objet: fields.objet ?? "",
    dateIntervention: todayIso(),
    constat: "",
    travauxRealises: "",
    lignes: [],
    tauxTVA: DEFAULT_TAUX_TVA,
    totalHT: 0,
    totalTTC: 0,
    photoPaths: [],
    status: "brouillon",
    authorId,
    createdAt: now,
    updatedAt: now,
  };
}

/** Garde une version du document (sous-collection versions : jamais modifiée ni supprimée). */
export async function addReportVersion(
  report: Report,
  motif: ReportVersion["motif"],
  by: { uid: string; nom: string },
): Promise<void> {
  const { id, ...data } = report;
  const version: Omit<ReportVersion, "id"> = {
    reportId: id,
    data,
    motif,
    savedAt: Date.now(),
    savedBy: by.uid,
    savedByNom: by.nom,
  };
  const vid = doc(collection(db, REPORTS, id, "versions")).id;
  await ecrireDoc({
    type: "set",
    chemin: `${REPORTS}/${id}/versions/${vid}`,
    data: stripUndefined(version),
  });
}

/** Versions d'un document, les plus récentes d'abord (patron et secrétaires). */
export function subscribeReportVersions(
  reportId: string,
  cb: (versions: ReportVersion[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, REPORTS, reportId, "versions"),
      orderBy("savedAt", "desc"),
    ),
    (snap) =>
      cb(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<ReportVersion, "id">),
          id: d.id,
        })),
      ),
    (e: FirestoreError) => onError?.(e),
  );
}
