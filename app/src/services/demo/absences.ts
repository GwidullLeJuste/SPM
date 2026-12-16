/** Démo : absences (congés, maladie), en mémoire (voir services/absences.ts). */
import type { Unsubscribe } from "firebase/firestore";

import { plageAbsence, remplacerAssignes } from "@/lib/absences";
import type { Absence, AbsenceJustificatif } from "@/types/models";

import { mutate, newId, watch } from "./store";
import { uploadLocalFile } from "./uploads";
import { type ErrorCallback, requireUid } from "./workOrders";

export const ABSENCES = "absences";

export type AbsenceInput = Pick<
  Absence,
  "uid" | "motif" | "du" | "au" | "remplacant" | "notes" | "justificatif"
>;

export function subscribeAbsences(
  depuisIso: string,
  cb: (absences: Absence[]) => void,
  _onError?: ErrorCallback,
  prive?: { uid: string; tout: boolean } | null,
): Unsubscribe {
  // Comme en vrai : motif, notes et arrêt seulement pour le bureau ou ses propres absences
  const voit = (a: Absence) => !!prive && (prive.tout || a.uid === prive.uid);
  return watch(
    (s) =>
      Object.values(s.absences ?? {})
        .filter((a) => a.au >= depuisIso)
        .map((a) => {
          if (voit(a)) return a;
          const { motif: _m, notes: _n, justificatif: _j, ...reste } = a;
          return reste;
        })
        .sort((a, b) => a.du.localeCompare(b.du)),
    cb,
  );
}

export function newAbsenceId(): string {
  return newId("abs");
}

export async function uploadJustificatif(
  uid: string,
  id: string,
  f: { uri: string; nom: string; mimeType: string },
): Promise<AbsenceJustificatif> {
  requireUid();
  const ext = f.mimeType === "application/pdf" ? "pdf" : f.mimeType === "image/png" ? "png" : "jpg";
  const path = `absences/${uid}/${id}/arret-${Date.now()}.${ext}`;
  await uploadLocalFile(f.uri, path, f.mimeType);
  return { path, nom: f.nom, mimeType: f.mimeType, ajouteLe: Date.now() };
}

export async function createAbsence(
  input: AbsenceInput,
  idDemande?: string,
): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const id = idDemande ?? newId("abs");
  await mutate((s) => {
    s.absences = {
      ...(s.absences ?? {}),
      [id]: {
        ...input,
        notes: input.notes?.trim() || undefined,
        id,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      },
    };
  });
  return id;
}

export async function updateAbsence(
  id: string,
  patch: Partial<AbsenceInput>,
): Promise<void> {
  requireUid();
  await mutate((s) => {
    const cur = s.absences?.[id];
    if (!cur) throw new Error("Absence introuvable.");
    s.absences![id] = { ...cur, ...patch, updatedAt: Date.now() };
  });
}

export async function deleteAbsence(id: string): Promise<void> {
  requireUid();
  await mutate((s) => {
    if (s.absences) delete s.absences[id];
  });
}

export async function transfererRendezVous(
  a: Pick<Absence, "uid" | "du" | "au" | "remplacant">,
): Promise<{ bons: number; evenements: number }> {
  requireUid();
  const [debut, fin] = plageAbsence(a);
  const dedans = (x: { assignedTo: string[]; rdv?: { start: number } | null }) =>
    !!x.rdv &&
    x.rdv.start >= debut &&
    x.rdv.start < fin &&
    x.assignedTo.includes(a.uid);
  return mutate((s) => {
    const now = Date.now();
    let bons = 0;
    let evenements = 0;
    for (const w of Object.values(s.workOrders))
      if (dedans(w)) {
        w.assignedTo = remplacerAssignes(w.assignedTo, a.uid, a.remplacant);
        w.updatedAt = now;
        bons++;
      }
    for (const e of Object.values(s.evenements ?? {}))
      if (dedans(e)) {
        e.assignedTo = remplacerAssignes(e.assignedTo, a.uid, a.remplacant);
        e.updatedAt = now;
        evenements++;
      }
    return { bons, evenements };
  });
}
