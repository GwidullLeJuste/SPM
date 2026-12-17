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

/** Partie privée d'une absence (motif, notes, arrêt) : absencesPrive/{même id} */
export const ABSENCES_PRIVE = "absencesPrive";
const CHAMPS_PRIVES = ["motif", "notes", "justificatif"] as const;
type Prive = Pick<Absence, "motif" | "notes" | "justificatif">;

/**
 * Absences qui ne sont pas finies avant `depuisIso` (yyyy-mm-dd). Le motif, les notes et
 * l'arrêt (données de santé) ne sont lus que par le bureau (`prive.tout`) ou pour ses
 * propres absences (`prive.uid`) ; pour les autres, l'absence n'a pas de motif.
 */
export function subscribeAbsences(
  depuisIso: string,
  cb: (absences: Absence[]) => void,
  onError?: ErrorCallback,
  prive?: { uid: string; tout: boolean } | null,
): Unsubscribe {
  let publiques: Absence[] | null = null;
  let privees = new Map<string, Prive>();
  const envoyer = () => {
    if (!publiques) return;
    cb(
      publiques
        .map((a) => ({ ...a, ...(privees.get(a.id) ?? {}) }))
        .sort((a, b) => a.du.localeCompare(b.du)),
    );
  };
  const arreter = onSnapshot(
    query(
      collection(db, ABSENCES),
      where("au", ">=", depuisIso),
      orderBy("au", "asc"),
    ),
    (snap) => {
      publiques = snap.docs.map((d) => ({
        ...(d.data() as Omit<Absence, "id">),
        id: d.id,
      }));
      envoyer();
    },
    (e: FirestoreError) => onError?.(e),
  );
  if (!prive) return arreter;
  const arreterPrive = onSnapshot(
    prive.tout
      ? query(collection(db, ABSENCES_PRIVE), where("au", ">=", depuisIso))
      : query(collection(db, ABSENCES_PRIVE), where("uid", "==", prive.uid)),
    (snap) => {
      privees = new Map(
        snap.docs.map((d) => {
          const x = d.data();
          return [
            d.id,
            {
              motif: x.motif,
              notes: x.notes,
              justificatif: x.justificatif,
            } as Prive,
          ];
        }),
      );
      envoyer();
    },
    // Sans le motif, la liste des absences reste affichée
    () => undefined,
  );
  return () => {
    arreter();
    arreterPrive();
  };
}

/** Sépare les champs publics (absences) et privés (absencesPrive) d'une absence. */
function separer<T extends Partial<AbsenceInput>>(data: T) {
  const pub: Record<string, unknown> = {};
  const priv: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data))
    ((CHAMPS_PRIVES as readonly string[]).includes(k) ? priv : pub)[k] = v;
  return { pub, priv };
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
  const { pub, priv } = separer({
    ...input,
    notes: input.notes?.trim() || undefined,
  });
  await ecrireDoc({
    type: "set",
    chemin: `${ABSENCES}/${ref.id}`,
    data: stripUndefined({
      ...pub,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    }),
  });
  await ecrireDoc({
    type: "set",
    chemin: `${ABSENCES_PRIVE}/${ref.id}`,
    data: stripUndefined({ ...priv, uid: input.uid, au: input.au }),
  });
  return ref.id;
}

export async function updateAbsence(
  id: string,
  patch: Partial<AbsenceInput>,
): Promise<void> {
  requireUid();
  const { pub, priv } = separer(stripUndefined(patch));
  await ecrireDoc({
    type: "update",
    chemin: `${ABSENCES}/${id}`,
    data: stripUndefined({ ...pub, updatedAt: Date.now() }),
  });
  // Partie privée : motif, notes, arrêt (et uid / dernier jour recopiés)
  if (Object.keys(priv).length || patch.au || patch.uid)
    await ecrireDoc({
      type: "set",
      merge: true,
      chemin: `${ABSENCES_PRIVE}/${id}`,
      data: stripUndefined({ ...priv, uid: patch.uid, au: patch.au }),
    });
}

export async function deleteAbsence(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${ABSENCES}/${id}` });
  await ecrireDoc({ type: "delete", chemin: `${ABSENCES_PRIVE}/${id}` });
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
