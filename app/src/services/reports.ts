/**
 * Accès Firestore aux attestations / devis (collection reports).
 */
import type { Validation } from "@/lib/historique-attestation";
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
  Report,
  ReportType,
  ReportVersion,
  WorkOrder,
} from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { completerPrix, completerPrixListe, suivreAvecPrix } from "./prix";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

const REPORTS = "reports";

export const DEFAULT_TAUX_TVA = 10;

/** Brouillon / données de création (sans id). */
type ReportDraft = Omit<Report, "id">;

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
    | "pdfPath"
  >
>;

function reportFromSnapshot(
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
  return suivreAvecPrix(
    (recevoir) =>
      onSnapshot(
        query(collection(db, REPORTS), ...constraints),
        (snap) => {
          let list = snap.docs.map(reportFromSnapshot);
          if (filter.workOrderId && filter.type)
            list = list.filter((r) => r.type === filter.type);
          recevoir(list);
        },
        (e: FirestoreError) => onError?.(e),
      ),
    cb,
    onError,
    !filter.workOrderId,
  );
}

/** Documents de plus de 12 mois (archives), lus une fois à la demande, les plus récents d'abord. */
export async function getArchivesReports(type?: ReportType): Promise<Report[]> {
  const c: QueryConstraint[] = [];
  if (type) c.push(where("type", "==", type));
  const anciens = where("createdAt", "<", debutEnDirect());
  c.push(anciens, orderBy("createdAt", "desc"));
  const snap = await getDocs(query(collection(db, REPORTS), ...c));
  return completerPrixListe(snap.docs.map(reportFromSnapshot), anciens);
}

/** Un document en temps réel ; `null` s'il n'existe pas. */
export function subscribeReport(
  id: string,
  cb: (report: Report | null) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return suivreAvecPrix(
    (recevoir) =>
      onSnapshot(
        doc(db, REPORTS, id),
        (snap) => recevoir(snap.exists() ? [reportFromSnapshot(snap)] : []),
        (e: FirestoreError) => onError?.(e),
      ),
    (l) => cb(l[0] ?? null),
    onError,
    false,
  );
}

async function getReport(id: string): Promise<Report | null> {
  const snap = await getDoc(doc(db, REPORTS, id));
  return snap.exists() ? completerPrix(reportFromSnapshot(snap)) : null;
}

/** Crée un document ; totaux recalculés depuis les lignes. Retourne l'id. */
export async function createReport(
  draft: ReportDraft | Omit<ReportDraft, "createdAt" | "updatedAt">,
  /** Chemin d'une écriture à attendre (ajout au bon, voir ajouterAuBon) */
  apres?: string,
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
    ...(apres ? { apres } : {}),
  });
  return ref.id;
}

/** Date des modifications parties d'ici : la même personne peut aussi écrire depuis sa montre */
const ecritesIci = new Set<number>();
export const ecriteIci = (updatedAt: number): boolean =>
  ecritesIci.has(updatedAt);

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
  /** Chemin d'une écriture à attendre (ajout au bon, voir ajouterAuBon) */
  apres?: string,
  /** Attestation validée : la version est écrite avec le document (suiteValidation) */
  validation?: Validation,
): Promise<void> {
  // Qui a modifié : les autres appareils qui ont le document ouvert se mettent à jour
  const data: Record<string, unknown> = {
    ...patch,
    updatedAt: Date.now(),
    updatedBy: requireUid(),
  };
  ecritesIci.add(data.updatedAt as number);
  const avecTotaux = patch.lignes !== undefined || patch.tauxTVA !== undefined;
  if (avecTotaux) {
    let lignes = patch.lignes;
    let taux = patch.tauxTVA;
    if (lignes === undefined || taux === undefined) {
      const current = await getReport(id).catch(() => null);
      lignes ??= current?.lignes;
      taux ??= current?.tauxTVA;
    }
    // Totaux provisoires, affichés tout de suite (jamais enregistrés : recalculés à la lecture) ;
    // sans le document (pas de réseau), aucun taux par défaut.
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
    ...(avecTotaux ? { prix: true } : {}),
    ...(verif
      ? {
          garde: { ...verif.garde } as Record<string, unknown>,
          perdu: verif.by,
        }
      : {}),
    ...(apres ? { apres } : {}),
    ...(validation ? { validation } : {}),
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

/** Id d'une version à venir */
export const nouvelleVersionId = (reportId: string): string =>
  doc(collection(db, REPORTS, reportId, "versions")).id;

/** Garde une version du document (sous-collection versions). Attestation validée : updateReport. */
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
  await ecrireDoc({
    type: "set",
    chemin: `${REPORTS}/${id}/versions/${nouvelleVersionId(id)}`,
    data: stripUndefined(version),
  });
}

/**
 * Versions « validation » enregistrées par cette personne (le technicien relit l'attestation
 * telle qu'il l'a validée, jamais les modifications faites ensuite par le bureau).
 */
export function subscribeMesValidations(
  reportId: string,
  uid: string,
  cb: (versions: ReportVersion[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, REPORTS, reportId, "versions"),
      where("savedBy", "==", uid),
      where("motif", "==", "validation"),
    ),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({
            ...(d.data() as Omit<ReportVersion, "id">),
            id: d.id,
          }))
          .sort((a, b) => b.savedAt - a.savedAt),
      ),
    (e: FirestoreError) => onError?.(e),
  );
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
