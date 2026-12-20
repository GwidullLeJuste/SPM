/**
 * Signalements (bug ou modification souhaitée) : collection retours/{id}.
 * Chacun envoie les siens et suit leur état ; le patron les lit tous, répond et les classe.
 * Photo facultative dans Storage retours/{uid}/{id}.jpg. La Cloud Function notifierRetour
 * prévient le patron d'un nouveau signalement, et l'auteur quand il est traité.
 */
import {
  collection,
  doc,
  type FirestoreError,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import type { Retour, StatutRetour, TypeRetour } from "@/types/models";

import { ecrireDoc, envoyerFichierPlusTard } from "./file-envoi";
import { db } from "./firebase";
import { safeFileName } from "./uploads";
import { type ErrorCallback, requireUid } from "./workOrders";

const RETOURS = "retours";

const lire = (d: { id: string; data: () => unknown }): Retour => ({
  ...(d.data() as Omit<Retour, "id">),
  id: d.id,
});

/** `uid` : seulement les siens ; null : tous (patron). */
export function subscribeRetours(
  uid: string | null,
  cb: (l: Retour[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const q = uid
    ? query(collection(db, RETOURS), where("auteurUid", "==", uid))
    : query(collection(db, RETOURS), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (s) => cb(s.docs.map(lire)),
    (e: FirestoreError) => onError?.(e),
  );
}

export async function envoyerRetour(input: {
  type: TypeRetour;
  texte: string;
  auteurNom: string;
  contexte: Retour["contexte"];
  photo?: { uri: string; mimeType: string } | null;
}): Promise<string> {
  const uid = requireUid();
  const id = doc(collection(db, RETOURS)).id;
  let photo: string | null = null;
  if (input.photo) {
    const png = input.photo.mimeType === "image/png";
    photo = `retours/${uid}/${safeFileName(id)}.${png ? "png" : "jpg"}`;
    await envoyerFichierPlusTard(
      input.photo.uri,
      photo,
      png ? "image/png" : "image/jpeg",
    );
  }
  await ecrireDoc({
    type: "set",
    chemin: `${RETOURS}/${id}`,
    data: {
      type: input.type,
      texte: input.texte.trim(),
      photo,
      auteurUid: uid,
      auteurNom: input.auteurNom, // vérifié par les règles : nom de la fiche
      createdAt: Date.now(),
      statut: "nouveau",
      contexte: input.contexte,
    },
  });
  return id;
}

/** Patron : change l'état et, s'il le veut, répond. */
export async function traiterRetour(
  id: string,
  statut: StatutRetour,
  reponse?: string | null,
): Promise<void> {
  requireUid();
  await ecrireDoc({
    type: "update",
    chemin: `${RETOURS}/${id}`,
    data: {
      statut,
      ...(reponse !== undefined
        ? { reponse: reponse?.trim() ? reponse.trim() : null }
        : {}),
      traiteLe: Date.now(),
    },
  });
}

/** Patron : efface un signalement. */
export async function effacerRetour(id: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${RETOURS}/${id}` });
}
