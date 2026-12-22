/**
 * Événements de l'agenda sans bon (collection evenements) : réunion, livraison,
 * rendez-vous fournisseur… Horodatages en epoch ms.
 */
import {
  collection,
  doc,
  type FirestoreError,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import type { Evenement, EvenementPhoto } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { envoyerFichierPlusTard, safeFileName } from "./uploads";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

export const EVENEMENTS = "evenements";

type EvenementInput = Pick<
  Evenement,
  | "titre"
  | "lieu"
  | "notes"
  | "rdv"
  | "assignedTo"
  | "photos"
  | "commandeId"
  | "codeAcces"
>;

/** Photos par événement : au plus 30 */
export const MAX_PHOTOS_EVENEMENT = 30;

/** Événements qui commencent dans [startMs, endMs[ ; `assignedTo` : ceux de cette personne. */
export function subscribeEvenementsForRange(
  startMs: number,
  endMs: number,
  cb: (evenements: Evenement[]) => void,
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
    query(collection(db, EVENEMENTS), ...constraints),
    (snap) =>
      cb(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<Evenement, "id">),
          id: d.id,
        })),
      ),
    (e: FirestoreError) => onError?.(e),
  );
}

/** Identifiant d'un nouvel événement, réservé avant l'enregistrement (pour y joindre des photos). */
export function newEvenementId(): string {
  return doc(collection(db, EVENEMENTS)).id;
}

/** Envoie une photo de l'événement `id` (même pas encore enregistré) et la renvoie. */
export async function uploadEvenementPhoto(
  id: string,
  photo: { uri: string; mimeType: string },
): Promise<EvenementPhoto> {
  const uid = requireUid();
  const ext =
    photo.mimeType === "image/png"
      ? "png"
      : photo.mimeType === "image/webp"
        ? "webp"
        : "jpg";
  const takenAt = Date.now();
  const path = `evenements/${safeFileName(id)}/photos/${uid}-${takenAt}.${ext}`;
  await envoyerFichierPlusTard(
    photo.uri,
    path,
    ext === "jpg" ? "image/jpeg" : photo.mimeType,
  );
  return { path, takenAt, by: uid };
}

export async function createEvenement(
  input: EvenementInput,
  id?: string,
): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const ref = id ? doc(db, EVENEMENTS, id) : doc(collection(db, EVENEMENTS));
  await ecrireDoc({
    type: "set",
    chemin: `${EVENEMENTS}/${ref.id}`,
    data: stripUndefined({
      ...input,
      titre: input.titre.trim(),
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
      updatedBy: uid,
    }),
  });
  return ref.id;
}

export async function updateEvenement(
  id: string,
  patch: Partial<EvenementInput>,
): Promise<void> {
  const uid = requireUid();
  await ecrireDoc({
    type: "update",
    chemin: `${EVENEMENTS}/${id}`,
    data: stripUndefined({ ...patch, updatedAt: Date.now(), updatedBy: uid }),
  });
}

export async function deleteEvenement(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${EVENEMENTS}/${id}` });
}
