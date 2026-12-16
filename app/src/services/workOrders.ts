/**
 * Accès Firestore aux bons de travaux (collection workOrders).
 * Horodatages en epoch ms ; l'id du bon est l'id du document.
 */
import {
  collection,
  doc,
  type DocumentData,
  type DocumentSnapshot,
  type FirestoreError,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import { debutEnDirect, reunir } from "@/lib/archives";
import { computeDateEcheance, OPEN_STATUSES } from "@/lib/dates";
import type { CalendarSlot, ContactSurPlace, WorkOrder } from "@/types/models";

import { auth, db } from "./firebase";
import { idDuBon } from "@/lib/conflits";

import { ecrireDoc } from "./file-envoi";

export const WORK_ORDERS = "workOrders";

export type ErrorCallback = (error: Error) => void;

/** Champs fournis à la création (le reste est calculé). */
export type WorkOrderInput = Omit<
  WorkOrder,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "createdBy"
  | "driveFolderId"
  | "driveFolderUrl"
>;

/** Champs modifiables après création. */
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

/**
 * Supprime récursivement les valeurs `undefined` (refusées par Firestore).
 * Les `null` sont conservés.
 */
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

/** uid de l'utilisateur connecté, ou erreur en français. */
export function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid)
    throw new Error("Vous devez être connecté pour effectuer cette action.");
  return uid;
}

export function workOrderFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): WorkOrder {
  const data: DocumentData = snap.data() ?? {};
  return {
    assignedTo: [],
    rdv: null,
    locataire: null,
    delaiJours: null,
    dateEcheance: null,
    ...data,
    id: snap.id,
  } as unknown as WorkOrder;
}

function byEcheance(a: WorkOrder, b: WorkOrder): number {
  if (a.dateEcheance === b.dateEcheance) return a.createdAt - b.createdAt;
  if (!a.dateEcheance) return 1;
  if (!b.dateEcheance) return -1;
  return a.dateEcheance < b.dateEcheance ? -1 : 1;
}

/** Bons ouverts (ni terminés, ni facturés, ni annulés), triés par échéance (sans échéance à la fin). */
export function subscribeOpenWorkOrders(
  cb: (workOrders: WorkOrder[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const q = query(
    collection(db, WORK_ORDERS),
    where("status", "in", [...OPEN_STATUSES]),
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map(workOrderFromSnapshot).sort(byEcheance)),
    (e: FirestoreError) => onError?.(e),
  );
}

/** Tous les bons, du plus récent au plus ancien (onglet BT de Documents). */
export function subscribeAllWorkOrders(
  cb: (workOrders: WorkOrder[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  // Les 12 derniers mois, plus les bons encore ouverts (même plus anciens) ;
  // le reste se cherche dans les archives (getArchivesWorkOrders)
  let recents: WorkOrder[] | null = null;
  let ouverts: WorkOrder[] | null = null;
  const envoyer = () => {
    if (recents && ouverts) cb(reunir(recents, ouverts));
  };
  const off1 = onSnapshot(
    query(
      collection(db, WORK_ORDERS),
      where("createdAt", ">=", debutEnDirect()),
      orderBy("createdAt", "desc"),
    ),
    (snap) => {
      recents = snap.docs.map(workOrderFromSnapshot);
      envoyer();
    },
    (e: FirestoreError) => onError?.(e),
  );
  const off2 = subscribeOpenWorkOrders((l) => {
    ouverts = l;
    envoyer();
  }, onError);
  return () => {
    off1();
    off2();
  };
}

/** Bons de plus de 12 mois (archives), lus une fois à la demande, les plus récents d'abord. */
export async function getArchivesWorkOrders(): Promise<WorkOrder[]> {
  const snap = await getDocs(
    query(
      collection(db, WORK_ORDERS),
      where("createdAt", "<", debutEnDirect()),
      orderBy("createdAt", "desc"),
    ),
  );
  return snap.docs.map(workOrderFromSnapshot);
}

/** Un bon en temps réel ; `null` s'il n'existe pas (ou plus). */
export function subscribeWorkOrder(
  id: string,
  cb: (workOrder: WorkOrder | null) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    doc(db, WORK_ORDERS, id),
    (snap) => cb(snap.exists() ? workOrderFromSnapshot(snap) : null),
    (e: FirestoreError) => onError?.(e),
  );
}

/**
 * Bons dont le RDV commence dans [startMs, endMs[ (calendrier), triés par heure de début.
 * `assignedTo` : ne garder que les bons de cet ouvrier.
 */
export function subscribeWorkOrdersForRange(
  startMs: number,
  endMs: number,
  cb: (workOrders: WorkOrder[]) => void,
  options: { assignedTo?: string } = {},
  onError?: ErrorCallback,
): Unsubscribe {
  const constraints: QueryConstraint[] = [];
  if (options.assignedTo)
    constraints.push(where("assignedTo", "array-contains", options.assignedTo));
  constraints.push(
    where("rdv.start", ">=", startMs),
    where("rdv.start", "<", endMs),
    orderBy("rdv.start", "asc"),
  );
  return onSnapshot(
    query(collection(db, WORK_ORDERS), ...constraints),
    (snap) => cb(snap.docs.map(workOrderFromSnapshot)),
    (e: FirestoreError) => onError?.(e),
  );
}

/**
 * Crée un bon. Calcule `dateEcheance` (émission + délai) si absente.
 * Retourne l'id du nouveau document.
 */
export async function createWorkOrder(input: WorkOrderInput): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  // Bon avec n° : son id vient du bailleur et du n°, deux personnes qui créent le même bon
  // en même temps tombent sur la même fiche (la 2e création n'écrase rien)
  const ref = input.urgence
    ? doc(collection(db, WORK_ORDERS))
    : doc(db, WORK_ORDERS, idDuBon(input.bailleur, input.numeroBon));
  const data: Omit<WorkOrder, "id"> = {
    ...input,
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
    updatedBy: uid,
  };
  await ecrireDoc({
    type: "set",
    chemin: `${WORK_ORDERS}/${ref.id}`,
    data: stripUndefined(data),
    nouveau: true,
  });
  return ref.id;
}

/**
 * Met à jour un bon (+ updatedAt). Si dateEmission et delaiJours sont fournis
 * sans dateEcheance, l'échéance est recalculée.
 */
export async function updateWorkOrder(
  id: string,
  patch: WorkOrderPatch,
): Promise<void> {
  const data: Record<string, unknown> = {
    ...patch,
    updatedAt: Date.now(),
    updatedBy: auth.currentUser?.uid,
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
  await ecrireDoc({
    type: "update",
    chemin: `${WORK_ORDERS}/${id}`,
    data: stripUndefined(data),
  });
}

/**
 * Fixe (ou supprime avec `null`) le rendez-vous et les ouvriers affectés.
 * Statut : 'planifie' si RDV, sinon 'a_planifier'.
 */
export async function setRdv(
  id: string,
  slot: CalendarSlot | null,
  assignedTo: string[],
  contactSurPlace?: ContactSurPlace | null,
  /** RDV et techniciens affichés à l'écran : s'ils ont changé ailleurs entre-temps, rien n'est écrasé */
  avant?: Pick<WorkOrder, "rdv" | "assignedTo">,
): Promise<void> {
  const garde = avant
    ? {
        rdv: avant.rdv ?? null,
        assignedTo: avant.assignedTo,
      }
    : undefined;
  await ecrireDoc({
    ...(garde ? { garde } : {}),
    type: "update",
    chemin: `${WORK_ORDERS}/${id}`,
    data: {
      rdv: slot ? { start: slot.start, end: slot.end } : null,
      assignedTo,
      ...(contactSurPlace !== undefined
        ? {
            contactSurPlace: contactSurPlace
              ? stripUndefined(contactSurPlace)
              : null,
          }
        : {}),
      status: slot ? "planifie" : "a_planifier",
      updatedAt: Date.now(),
      ...(auth.currentUser ? { updatedBy: auth.currentUser.uid } : {}),
    },
  });
}

/** Recherche un bon par numéro (contrôle de doublon) ; `null` si aucun. */
export async function findByNumeroBon(
  numeroBon: string,
): Promise<WorkOrder | null> {
  const n = numeroBon.trim();
  if (!n) return null;
  const snap = await getDocs(
    query(collection(db, WORK_ORDERS), where("numeroBon", "==", n), limit(1)),
  );
  return snap.empty ? null : workOrderFromSnapshot(snap.docs[0]);
}
