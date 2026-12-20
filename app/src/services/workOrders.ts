/**
 * Accès Firestore aux bons de travaux (collection workOrders).
 * Horodatages en epoch ms ; l'id du bon est l'id du document.
 */
import { normaliserBon } from "@/lib/donnees-sures";
import {
  collection,
  doc,
  type DocumentData,
  type DocumentSnapshot,
  type FirestoreError,
  getDoc,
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
import { idDuBon, idDuBonAncien } from "@/lib/conflits";
import { enLigne } from "@/lib/hors-ligne/reseau";

import { ecrireDoc, issueCreation, type IssueCreation } from "./file-envoi";

export const WORK_ORDERS = "workOrders";

export type ErrorCallback = (error: Error) => void;

/** Champs fournis à la création (le reste est calculé). */
type WorkOrderInput = Omit<
  WorkOrder,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "createdBy"
  | "driveFolderId"
  | "driveFolderUrl"
>;

/** Champs modifiables après création. */
type WorkOrderPatch = Partial<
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

function workOrderFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): WorkOrder {
  // Données de l'Excel, d'anciennes versions ou du connecteur : ramenées au bon type
  return normaliserBon(snap.data(), snap.id);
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
/** Contact copié de l'annuaire : textes coupés aux limites des règles (sinon le bon ne s'enregistre plus). */
function contactBorne(c: ContactSurPlace): ContactSurPlace {
  const cut = (x: string | undefined, n: number) =>
    typeof x === "string" ? x.slice(0, n) : x;
  return {
    ...c,
    nom: cut(c.nom, 200) ?? "",
    telephone: cut(c.telephone, 100),
    mail: cut(c.mail, 200),
    residence: cut(c.residence, 200),
  };
}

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
  const ancien = input.urgence
    ? null
    : idDuBonAncien(input.bailleur, input.numeroBon);
  await ecrireDoc({
    type: "set",
    chemin: `${WORK_ORDERS}/${ref.id}`,
    data: stripUndefined(data),
    nouveau: true,
    // Même bon créé par une version d'avant (id sans la ponctuation du n°)
    // (seulement s'il a le même n°, ponctuation comprise)
    ...(ancien && ancien !== ref.id
      ? {
          aussi: [
            {
              chemin: `${WORK_ORDERS}/${ancien}`,
              si: { numeroBon: data.numeroBon },
            },
          ],
        }
      : {}),
  });
  creesIci.set(ref.id, { createdAt: now, createdBy: uid });
  return ref.id;
}

/** Bons créés par ce téléphone dans cette session : de quoi reconnaître « le mien » */
const creesIci = new Map<string, { createdAt: number; createdBy: string }>();

/**
 * Création d'un bon : faite par ce téléphone, ou le bon existait déjà (alors rien n'a été
 * touché). « inconnu » sans réponse dans le délai (sans réseau : décidé à l'envoi).
 */
export async function issueCreationBon(
  id: string,
  ms = 8000,
): Promise<IssueCreation> {
  // Sans réseau, inutile d'attendre : la création se décide à l'envoi
  const issue = await issueCreation(`${WORK_ORDERS}/${id}`, enLigne() ? ms : 0);
  return issue.etat === "existait"
    ? { etat: "existait", chemin: issue.chemin.slice(WORK_ORDERS.length + 1) }
    : issue;
}

/**
 * Joint le fichier source au bon qui vient d'être créé ici, seulement si c'est bien ce bon
 * (vérifié à l'envoi, même hors ligne) : un bon qui existait déjà n'est jamais modifié.
 */
export async function joindreSourceSiCree(
  id: string,
  sourceFilePath: string,
): Promise<void> {
  const cree = creesIci.get(id);
  if (!cree) return;
  await ecrireDoc({
    type: "update",
    chemin: `${WORK_ORDERS}/${id}`,
    data: { sourceFilePath, updatedAt: Date.now(), updatedBy: cree.createdBy },
    condition: cree,
  });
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
 * Le technicien s'ajoute au bon (avant d'y rattacher un document, N6). Mise à jour vérifiée :
 * si les techniciens du bon ont changé ailleurs entre-temps, la liste est fusionnée (rien n'est écrasé). Renvoie le
 * chemin du bon, à donner en `apres` au document (il part une fois l'ajout arrivé).
 */
export async function ajouterAuBon(
  wo: Pick<WorkOrder, "id" | "assignedTo">,
  uid: string,
): Promise<string> {
  const chemin = `${WORK_ORDERS}/${wo.id}`;
  await ecrireDoc({
    garde: { assignedTo: wo.assignedTo ?? [] },
    // changé ailleurs entre-temps : on s'ajoute à la liste du serveur (rien n'est perdu)
    fusion: ["assignedTo"],
    type: "update",
    chemin,
    data: {
      assignedTo: [...(wo.assignedTo ?? []), uid],
      updatedAt: Date.now(),
      updatedBy: uid,
    },
  });
  return chemin;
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
              ? stripUndefined(contactBorne(contactSurPlace))
              : null,
          }
        : {}),
      status: slot ? "planifie" : "a_planifier",
      updatedAt: Date.now(),
      ...(auth.currentUser ? { updatedBy: auth.currentUser.uid } : {}),
    },
  });
}

/**
 * Recherche un bon par bailleur et numéro (contrôle de doublon) ; `null` si aucun. Le même
 * n° chez un autre bailleur est un autre bon.
 */
export async function findByNumeroBon(
  bailleur: string,
  numeroBon: string,
): Promise<WorkOrder | null> {
  const n = numeroBon.trim();
  if (!n) return null;
  const id = idDuBon(bailleur, n);
  for (const i of new Set([id, idDuBonAncien(bailleur, n)])) {
    const d = await getDoc(doc(db, WORK_ORDERS, i));
    if (!d.exists()) continue;
    const w = workOrderFromSnapshot(d);
    // id d'avant : « 12/345 » et « 12-345 » y tombaient sur le même bon
    if (idDuBon(w.bailleur ?? "", w.numeroBon ?? "") === id) return w;
  }
  // Bons d'avant les id calculés (id au hasard) : même n° et même bailleur
  const snap = await getDocs(
    query(collection(db, WORK_ORDERS), where("numeroBon", "==", n), limit(20)),
  );
  const bon = snap.docs
    .map(workOrderFromSnapshot)
    .find((w) => idDuBon(w.bailleur ?? "", n) === id);
  return bon ?? null;
}
