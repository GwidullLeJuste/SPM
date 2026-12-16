/**
 * MODE DÉMO — remplace services/reports.ts (mêmes exports, données en mémoire).
 */
import type { Unsubscribe } from "firebase/firestore";

import { toIsoDate, todayIso } from "@/lib/dates";
import { computeTotals } from "@/lib/format";
import type {
  ExtractedFields,
  Report,
  ReportType,
  ReportVersion,
  WorkOrder,
} from "@/types/models";

import { clone, getState, mutate, newId, ready, watch } from "./store";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

export const REPORTS = "reports";
export const DEFAULT_TAUX_TVA = 10;

export type ReportDraft = Omit<Report, "id">;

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

export function reportFromSnapshot(snap: {
  id: string;
  data: () => Record<string, unknown> | undefined;
}): Report {
  return {
    lignes: [],
    photoPaths: [],
    locataire: null,
    workOrderId: null,
    ...(snap.data() ?? {}),
    id: snap.id,
  } as unknown as Report;
}

export function subscribeReports(
  filter: { type?: ReportType; workOrderId?: string },
  cb: (reports: Report[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.reports)
        .filter(
          (r) => !filter.workOrderId || r.workOrderId === filter.workOrderId,
        )
        .filter((r) => !filter.type || r.type === filter.type)
        .sort((a, b) => b.createdAt - a.createdAt),
    cb,
  );
}

export function subscribeReport(
  id: string,
  cb: (report: Report | null) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => s.reports[id] ?? null, cb);
}

export async function getReport(id: string): Promise<Report | null> {
  await ready;
  const r = getState().reports[id];
  return r ? clone(r) : null;
}

export async function createReport(
  draft: ReportDraft | Omit<ReportDraft, "createdAt" | "updatedAt">,
): Promise<string> {
  const now = Date.now();
  const id = newId("rep");
  const { totalHT, totalTTC } = computeTotals(draft.lignes, draft.tauxTVA);
  const data: Report = {
    ...clone(draft),
    id,
    authorId: draft.authorId || requireUid(),
    totalHT,
    totalTTC,
    createdAt: now,
    updatedAt: now,
  };
  await mutate((s) => {
    s.reports[id] = stripUndefined(data);
  });
  return id;
}

export async function deleteReport(id: string): Promise<void> {
  await mutate((s) => {
    delete s.reports[id];
  });
}

export async function updateReport(
  id: string,
  patch: ReportPatch,
  // Démo : une seule personne à la fois, pas de vérification
  _verif?: {
    garde: Partial<Record<keyof ReportPatch, unknown>>;
    by: { uid: string; nom: string };
  },
): Promise<void> {
  await mutate((s) => {
    const cur = s.reports[id];
    if (!cur) throw new Error("Élément introuvable.");
    const next = {
      ...cur,
      ...stripUndefined(clone(patch)),
      updatedAt: Date.now(),
      updatedBy: s.sessionUid ?? undefined,
    } as Report;
    const { totalHT, totalTTC } = computeTotals(
      next.lignes ?? [],
      next.tauxTVA ?? DEFAULT_TAUX_TVA,
    );
    next.totalHT = totalHT;
    next.totalTTC = totalTTC;
    s.reports[id] = next;
  });
}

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

export async function addReportVersion(
  report: Report,
  motif: ReportVersion["motif"],
  by: { uid: string; nom: string },
): Promise<void> {
  const { id: reportId, ...data } = clone(report);
  const id = newId("ver");
  await mutate((s) => {
    s.reportVersions ??= {};
    s.reportVersions[id] = {
      id,
      reportId,
      data,
      motif,
      savedAt: Date.now(),
      savedBy: by.uid,
      savedByNom: by.nom,
    };
  });
}

export function subscribeReportVersions(
  reportId: string,
  cb: (versions: ReportVersion[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.reportVersions ?? {})
        .filter((v) => v.reportId === reportId)
        .sort((a, b) => b.savedAt - a.savedAt),
    cb,
  );
}

/**
 * Démo : simule une modification faite sur un autre appareil (essais et captures du
 * message « Modifié en même temps »). Ex. __spmModifAilleurs("rep-1", { constat: "…" }, "demo-bureau")
 */
(
  globalThis as {
    __spmModifAilleurs?: (
      id: string,
      patch: ReportPatch,
      uid: string,
    ) => Promise<void>;
  }
).__spmModifAilleurs = (id, patch, uid) =>
  mutate((s) => {
    const cur = s.reports[id];
    if (cur)
      s.reports[id] = {
        ...cur,
        ...stripUndefined(clone(patch)),
        updatedAt: Date.now(),
        updatedBy: uid,
      } as Report;
  });

/** Démo : tout est chargé, pas d'archives. */
export async function getArchivesReports(
  _type?: ReportType,
): Promise<Report[]> {
  return [];
}
