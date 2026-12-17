/**
 * MODE DÉMO — remplace services/workOrders.ts (mêmes exports, données en mémoire).
 */
import type { Unsubscribe } from "firebase/firestore";

import { idDuBon } from "@/lib/conflits";
import { computeDateEcheance, OPEN_STATUSES } from "@/lib/dates";
import type { CalendarSlot, ContactSurPlace, WorkOrder } from "@/types/models";

import { auth } from "./firebase";
import { clone, getState, mutate, newId, ready, watch } from "./store";

export const WORK_ORDERS = "workOrders";

export type ErrorCallback = (error: Error) => void;

export type WorkOrderInput = Omit<
  WorkOrder,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "createdBy"
  | "driveFolderId"
  | "driveFolderUrl"
>;

export type WorkOrderPatch = Partial<
  Omit<
    WorkOrder,
    | "id"
    | "createdAt"
    | "updatedAt"
    | "createdBy"
    | "driveFolderId"
    | "driveFolderUrl"
  >
>;

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => stripUndefined(v)) as T;
  if (
    value &&
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

export function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid)
    throw new Error("Vous devez être connecté pour effectuer cette action.");
  return uid;
}

/** Démo : pas de snapshot Firestore ; normalise un objet brut. */
export function workOrderFromSnapshot(snap: {
  id: string;
  data: () => Record<string, unknown> | undefined;
}): WorkOrder {
  return {
    assignedTo: [],
    rdv: null,
    locataire: null,
    delaiJours: null,
    dateEcheance: null,
    ...(snap.data() ?? {}),
    id: snap.id,
  } as unknown as WorkOrder;
}

function byEcheance(a: WorkOrder, b: WorkOrder): number {
  if (a.dateEcheance === b.dateEcheance) return a.createdAt - b.createdAt;
  if (!a.dateEcheance) return 1;
  if (!b.dateEcheance) return -1;
  return a.dateEcheance < b.dateEcheance ? -1 : 1;
}

export function subscribeOpenWorkOrders(
  cb: (workOrders: WorkOrder[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.workOrders)
        .filter((w) => OPEN_STATUSES.includes(w.status))
        .sort(byEcheance),
    cb,
  );
}

export function subscribeAllWorkOrders(
  cb: (workOrders: WorkOrder[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.workOrders).sort((a, b) => b.createdAt - a.createdAt),
    cb,
  );
}

export function subscribeWorkOrder(
  id: string,
  cb: (workOrder: WorkOrder | null) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => s.workOrders[id] ?? null, cb);
}

export function subscribeWorkOrdersForRange(
  startMs: number,
  endMs: number,
  cb: (workOrders: WorkOrder[]) => void,
  options: { assignedTo?: string } = {},
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.workOrders)
        .filter((w) => w.rdv && w.rdv.start >= startMs && w.rdv.start < endMs)
        .filter(
          (w) =>
            !options.assignedTo || w.assignedTo.includes(options.assignedTo),
        )
        .sort((a, b) => a.rdv!.start - b.rdv!.start),
    cb,
  );
}

export async function createWorkOrder(input: WorkOrderInput): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const id = newId("wo");
  const data: WorkOrder = {
    ...clone(input),
    id,
    numeroBon: input.numeroBon.trim(),
    adresse: { ...input.adresse, ville: input.adresse.ville.trim() },
    assignedTo: input.assignedTo ?? [],
    rdv: input.rdv ?? null,
    locataire: input.locataire ?? null,
    delaiJours: input.delaiJours ?? null,
    dateEcheance:
      input.dateEcheance ||
      computeDateEcheance(input.dateEmission, input.delaiJours),
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
  };
  await mutate((s) => {
    s.workOrders[id] = stripUndefined(data);
  });
  return id;
}

function notFound(): Error {
  return new Error("Élément introuvable.");
}

export async function updateWorkOrder(
  id: string,
  patch: WorkOrderPatch,
): Promise<void> {
  const data: Record<string, unknown> = {
    ...clone(patch),
    updatedAt: Date.now(),
  };
  if (
    patch.dateEcheance === undefined &&
    patch.dateEmission !== undefined &&
    patch.delaiJours !== undefined
  ) {
    data.dateEcheance = computeDateEcheance(
      patch.dateEmission,
      patch.delaiJours,
    );
  }
  await mutate((s) => {
    const cur = s.workOrders[id];
    if (!cur) throw notFound();
    s.workOrders[id] = { ...cur, ...stripUndefined(data) } as WorkOrder;
  });
}

export async function setRdv(
  id: string,
  slot: CalendarSlot | null,
  assignedTo: string[],
  contactSurPlace?: ContactSurPlace | null,
  _avant?: Pick<WorkOrder, "rdv" | "assignedTo">,
): Promise<void> {
  await mutate((s) => {
    const cur = s.workOrders[id];
    if (!cur) throw notFound();
    s.workOrders[id] = {
      ...cur,
      rdv: slot ? { start: slot.start, end: slot.end } : null,
      assignedTo: [...assignedTo],
      ...(contactSurPlace !== undefined
        ? {
            contactSurPlace: contactSurPlace
              ? stripUndefined({ ...contactSurPlace })
              : null,
          }
        : {}),
      status: slot ? "planifie" : "a_planifier",
      updatedAt: Date.now(),
    };
  });
}

export async function findByNumeroBon(
  bailleur: string,
  numeroBon: string,
): Promise<WorkOrder | null> {
  const n = numeroBon.trim();
  if (!n) return null;
  await ready;
  const found = Object.values(getState().workOrders).find(
    (w) => idDuBon(w.bailleur ?? "", w.numeroBon ?? "") === idDuBon(bailleur, n),
  );
  return found ? clone(found) : null;
}

/** Démo : la création se fait toujours ici. */
export async function issueCreationBon(
  _id: string,
  _ms?: number,
): Promise<{ etat: "cree" }> {
  return { etat: "cree" };
}

export async function joindreSourceSiCree(
  id: string,
  sourceFilePath: string,
): Promise<void> {
  await updateWorkOrder(id, { sourceFilePath });
}

/** Démo : tout est chargé, pas d'archives. */
export async function getArchivesWorkOrders(): Promise<WorkOrder[]> {
  return [];
}
