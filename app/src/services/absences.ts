/**
 * Absences (congés, maladie) — collection absences. Dates en yyyy-mm-dd (journées entières).
 * À l'enregistrement, les rendez-vous de la personne sur la période passent au remplaçant.
 */
import {
  collection,
  doc,
  type FirestoreError,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import { plageAbsence, remplacerAssignes } from "@/lib/absences";
import type { Absence, AbsenceJustificatif } from "@/types/models";

import { EVENEMENTS } from "./evenements";
import { auth, db } from "./firebase";
import { ecrireDoc, envoyerFichierPlusTard } from "./file-envoi";
import {
  type ErrorCallback,
  requireUid,
  stripUndefined,
  WORK_ORDERS,
} from "./workOrders";

export const ABSENCES = "absences";

export type AbsenceInput = Pick<
  Absence,
  "uid" | "motif" | "du" | "au" | "remplacant" | "notes" | "justificatif"
>;

/** Absences qui ne sont pas finies avant `depuisIso` (yyyy-mm-dd). */
export function subscribeAbsences(
  depuisIso: string,
  cb: (absences: Absence[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, ABSENCES),
      where("au", ">=", depuisIso),
      orderBy("au", "asc"),
    ),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ ...(d.data() as Omit<Absence, "id">), id: d.id }))
          .sort((a, b) => a.du.localeCompare(b.du)),
      ),
    (e: FirestoreError) => onError?.(e),
  );
}

/** Identifiant d'une nouvelle absence, réservé avant l'enregistrement (pour y joindre l'arrêt). */
export function newAbsenceId(): string {
  return doc(collection(db, ABSENCES)).id;
}

/** Envoie l'arrêt de travail (scan PDF ou photo) de l'absence `id` de `uid`. */
export async function uploadJustificatif(
  uid: string,
  id: string,
  f: { uri: string; nom: string; mimeType: string },
): Promise<AbsenceJustificatif> {
  requireUid();
  const ext = f.mimeType === "application/pdf" ? "pdf" : f.mimeType === "image/png" ? "png" : "jpg";
  const path = `absences/${uid}/${id}/arret-${Date.now()}.${ext}`;
  await envoyerFichierPlusTard(
    f.uri,
    path,
    ext === "jpg" ? "image/jpeg" : f.mimeType,
  );
  return { path, nom: f.nom, mimeType: f.mimeType, ajouteLe: Date.now() };
}

export async function createAbsence(
  input: AbsenceInput,
  id?: string,
): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const ref = id ? doc(db, ABSENCES, id) : doc(collection(db, ABSENCES));
  await ecrireDoc({
    type: "set",
    chemin: `${ABSENCES}/${ref.id}`,
    data: stripUndefined({
      ...input,
      notes: input.notes?.trim() || undefined,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    }),
  });
  return ref.id;
}

export async function updateAbsence(
  id: string,
  patch: Partial<AbsenceInput>,
): Promise<void> {
  requireUid();
  await ecrireDoc({
    type: "update",
    chemin: `${ABSENCES}/${id}`,
    data: stripUndefined({ ...patch, updatedAt: Date.now() }),
  });
}

export async function deleteAbsence(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${ABSENCES}/${id}` });
}

/**
 * Passe au remplaçant les bons et événements de l'absent qui commencent pendant l'absence.
 * Renvoie le nombre de rendez-vous transférés.
 */
export async function transfererRendezVous(
  a: Pick<Absence, "uid" | "du" | "au" | "remplacant">,
): Promise<{ bons: number; evenements: number }> {
  requireUid();
  const [debut, fin] = plageAbsence(a);
  const chercher = (col: string) =>
    getDocs(
      query(
        collection(db, col),
        where("assignedTo", "array-contains", a.uid),
        where("rdv.start", ">=", debut),
        where("rdv.start", "<", fin),
      ),
    );
  const [bons, evs] = await Promise.all([
    chercher(WORK_ORDERS),
    chercher(EVENEMENTS),
  ]);
  const now = Date.now();
  const par = auth.currentUser?.uid;
  await Promise.all([
    ...bons.docs.map((d) =>
      ecrireDoc({
        type: "update",
        chemin: `${WORK_ORDERS}/${d.id}`,
        data: {
          assignedTo: remplacerAssignes(
            (d.data().assignedTo as string[]) ?? [],
            a.uid,
            a.remplacant,
          ),
          updatedAt: now,
          ...(par ? { updatedBy: par } : {}),
        },
      }),
    ),
    ...evs.docs.map((d) =>
      ecrireDoc({
        type: "update",
        chemin: `${EVENEMENTS}/${d.id}`,
        data: {
          assignedTo: remplacerAssignes(
            (d.data().assignedTo as string[]) ?? [],
            a.uid,
            a.remplacant,
          ),
          updatedAt: now,
          ...(par ? { updatedBy: par } : {}),
        },
      }),
    ),
  ]);
  return { bons: bons.size, evenements: evs.size };
}
