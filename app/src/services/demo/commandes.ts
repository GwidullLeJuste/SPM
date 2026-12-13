/** Démo : commandes de matériel en mémoire (voir services/commandes.ts). */
import type { Unsubscribe } from "firebase/firestore";

import {
  type Recuperation,
  champsCreation,
  champsEtape,
  champsRecuperation,
} from "@/lib/commandes";
import type { Commande, CommandeStatut, EvenementPhoto } from "@/types/models";

import { mutate, newId, watch } from "./store";
import { safeFileName, uploadLocalFile } from "./uploads";
import { type ErrorCallback, requireUid } from "./workOrders";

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

export function subscribeCommandes(
  cb: (l: Commande[]) => void,
  options: { tout: boolean; uid: string },
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.commandes ?? {}).filter(
        (c) =>
          options.tout ||
          c.demandePar === options.uid ||
          c.recuperateur === options.uid ||
          c.detenteur === options.uid ||
          !!c.equipe?.includes(options.uid) ||
          !!c.equipe?.includes("tous") ||
          c.statut === "recuperee",
      ),
    cb,
  );
}

export function newCommandeId(): string {
  return newId("cmd");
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
  await uploadLocalFile(photo.uri, path, photo.mimeType);
  return { path, takenAt, by: uid };
}

export async function createCommande(
  input: CommandeInput,
  id?: string,
): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const cid = id ?? newId("cmd");
  await mutate((s) => {
    s.commandes = {
      ...(s.commandes ?? {}),
      [cid]: {
        ...input,
        materiel: input.materiel.trim(),
        id: cid,
        ...champsCreation(input.dispo, input.detenteur, uid, now),
        demandePar: uid,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
      },
    };
  });
  return cid;
}

export async function updateCommande(
  id: string,
  patch: Partial<Commande>,
): Promise<void> {
  const uid = requireUid();
  const { id: _id, demandePar: _d, createdAt: _c, ...reste } = patch;
  await mutate((s) => {
    const cur = s.commandes?.[id];
    if (!cur) throw new Error("Commande introuvable.");
    s.commandes![id] = {
      ...cur,
      ...reste,
      updatedAt: Date.now(),
      updatedBy: uid,
    };
  });
}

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
  await mutate((s) => {
    if (s.commandes) delete s.commandes[id];
  });
}
