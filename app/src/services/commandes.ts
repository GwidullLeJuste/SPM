/**
 * Commandes de matériel chez un fournisseur (collection commandes).
 * Patron et secrétaires voient tout ; un technicien voit ses demandes et celles qu'il
 * doit aller chercher.
 */
import {
  collection,
  doc,
  type FirestoreError,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import {
  type Recuperation,
  champsCreation,
  champsEtape,
  champsRecuperation,
} from "@/lib/commandes";
import type { Commande, CommandeStatut, EvenementPhoto } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { envoyerFichierPlusTard, safeFileName } from "./uploads";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

export const COMMANDES = "commandes";
export const MAX_PHOTOS_COMMANDE = 10;

export type CommandeInput = Pick<
  Commande,
  | "modele"
  | "details"
  | "materiel"
  | "quantite"
  | "reference"
  | "urgent"
  | "fournisseur"
  | "notes"
  | "photos"
  | "workOrderId"
  | "reportId"
  | "pour"
  | "planning"
  | "dispo"
  | "detenteur"
  | "equipe"
>;

const lire = (snap: { docs: { id: string; data: () => unknown }[] }) =>
  snap.docs.map((d) => ({ ...(d.data() as Omit<Commande, "id">), id: d.id }));

/** `tout` : patron / secrétaires ; sinon les commandes de `uid` (demandées ou à aller chercher). */
export function subscribeCommandes(
  cb: (l: Commande[]) => void,
  options: { tout: boolean; uid: string },
  onError?: ErrorCallback,
): Unsubscribe {
  const ko = (e: FirestoreError) => onError?.(e);
  if (options.tout) {
    return onSnapshot(
      query(
        collection(db, COMMANDES),
        orderBy("createdAt", "desc"),
        limit(300),
      ),
      (s) => cb(lire(s)),
      ko,
    );
  }
  // Ses demandes, celles qu'il va chercher, le matériel qu'il a avec lui, et le matériel
  // des rendez-vous où il est assigné (ou des événements pour toute l'équipe)
  const requetes = [
    where("demandePar", "==", options.uid),
    where("recuperateur", "==", options.uid),
    where("detenteur", "==", options.uid),
    where("equipe", "array-contains", options.uid),
    where("equipe", "array-contains", "tous"),
    // Matériel récupéré : visible par toute l'équipe (qui l'a récupéré, où il est)
    where("statut", "==", "recuperee"),
  ];
  const parts: (Commande[] | null)[] = requetes.map(() => null);
  const envoyer = () => {
    if (parts.some((p) => p === null)) return;
    const m = new Map(parts.flatMap((p) => p ?? []).map((c) => [c.id, c]));
    cb([...m.values()]);
  };
  const stops = requetes.map((w, k) =>
    onSnapshot(
      query(collection(db, COMMANDES), w, limit(200)),
      (snap) => {
        parts[k] = lire(snap);
        envoyer();
      },
      ko,
    ),
  );
  return () => stops.forEach((f) => f());
}

export function newCommandeId(): string {
  return doc(collection(db, COMMANDES)).id;
}

export async function uploadCommandePhoto(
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
  const path = `commandes/${safeFileName(id)}/photos/${takenAt}.${ext}`;
  await envoyerFichierPlusTard(
    photo.uri,
    path,
    ext === "jpg" ? "image/jpeg" : photo.mimeType,
  );
  return { path, takenAt, by: uid };
}

export async function createCommande(
  input: CommandeInput,
  id?: string,
): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const cid = id ?? newCommandeId();
  await ecrireDoc({
    type: "set",
    chemin: `${COMMANDES}/${cid}`,
    data: stripUndefined({
      ...input,
      materiel: input.materiel.trim(),
      ...champsCreation(input.dispo, input.detenteur, uid, now),
      demandePar: uid,
      createdAt: now,
      updatedAt: now,
      updatedBy: uid,
    }),
  });
  return cid;
}

export async function updateCommande(
  id: string,
  patch: Partial<Commande>,
): Promise<void> {
  const uid = requireUid();
  const { id: _id, demandePar: _d, createdAt: _c, ...reste } = patch;
  await ecrireDoc({
    type: "update",
    chemin: `${COMMANDES}/${id}`,
    data: stripUndefined({ ...reste, updatedAt: Date.now(), updatedBy: uid }),
  });
}

/** Passe la commande à l'étape `statut` (date et personne enregistrées). */
export async function changerEtape(
  id: string,
  statut: CommandeStatut,
): Promise<void> {
  const uid = requireUid();
  await updateCommande(id, champsEtape(statut, uid, Date.now()));
}

/** Matériel récupéré (ou livré) : par qui, et où il est maintenant */
export async function recupererCommande(
  id: string,
  r: Recuperation,
): Promise<void> {
  const uid = requireUid();
  await updateCommande(id, champsRecuperation(r, uid, Date.now()));
}

/** Le matériel change de place (rangé au bureau, confié à une personne) */
export async function deplacerMateriel(
  id: string,
  ou: { rangement: "bureau" | "personne"; detenteur?: string | null },
): Promise<void> {
  await updateCommande(id, {
    rangement: ou.rangement,
    detenteur: ou.rangement === "personne" ? (ou.detenteur ?? null) : null,
  });
}

export async function deleteCommande(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${COMMANDES}/${id}` });
}
