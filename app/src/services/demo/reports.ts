/**
 * MODE DÉMO — remplace services/reports.ts (mêmes exports, données en mémoire).
 */
import { suiteValidation, type Validation } from "@/lib/historique-attestation";
import type { Unsubscribe } from "firebase/firestore";

import { toIsoDate, todayIso } from "@/lib/dates";
import { computeTotals } from "@/lib/format";
import type {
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
    | "pdfPath"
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

/** Démo : un seul appareil */
export const ecriteIci = (_updatedAt: number): boolean => true;

export async function updateReport(
  id: string,
  patch: ReportPatch,
  // Démo : une seule personne à la fois, pas de vérification
  _verif?: {
    garde: Partial<Record<keyof ReportPatch, unknown>>;
    by: { uid: string; nom: string };
  },
  _apres?: string,
  validation?: Validation,
): Promise<void> {
  await mutate((s) => {
    const cur = s.reports[id];
    if (!cur) throw new Error("Élément introuvable.");
    const next = {
      ...cur,
      ...stripUndefined(clone(patch)),
      ...(validation ? suiteValidation(cur, validation) : {}),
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
    if (validation) {
      const { id: _id, ...data } = clone(next);
      void _id;
      const vid = String(next.versionValidee);
      s.reportVersions ??= {};
      s.reportVersions[vid] = {
        id: vid,
        reportId: id,
        data,
        motif: "validation",
        savedAt: validation.le,
        savedBy: validation.uid,
        savedByNom: validation.nom,
      };
    }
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

export const nouvelleVersionId = (_reportId: string): string => newId("ver");

export async function addReportVersion(
  report: Report,
  motif: ReportVersion["motif"],
  by: { uid: string; nom: string },
): Promise<void> {
  const { id: reportId, ...data } = clone(report);
  const id = nouvelleVersionId(reportId);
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

export function subscribeMesValidations(
  reportId: string,
  uid: string,
  cb: (versions: ReportVersion[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.reportVersions ?? {})
        .filter(
          (v) =>
            v.reportId === reportId &&
            v.savedBy === uid &&
            v.motif === "validation",
        )
        .sort((a, b) => b.savedAt - a.savedAt),
    cb,
  );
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
