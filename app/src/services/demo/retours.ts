/** MODE DÉMO — remplace services/retours.ts (mêmes exports, données en mémoire). */
import type { Unsubscribe } from "firebase/firestore";

import type { Retour, StatutRetour, TypeRetour } from "@/types/models";

import { mutate, newId, watch } from "./store";
import { uploadLocalFile } from "./uploads";
import { type ErrorCallback, requireUid } from "./workOrders";

export const RETOURS = "retours";

export function subscribeRetours(
  uid: string | null,
  cb: (l: Retour[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.retours ?? {})
        .filter((r) => !uid || r.auteurUid === uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    cb,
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
  const id = newId("retour");
  let photo: string | null = null;
  if (input.photo) {
    const png = input.photo.mimeType === "image/png";
    photo = `retours/${uid}/${id}.${png ? "png" : "jpg"}`;
    await uploadLocalFile(
      input.photo.uri,
      photo,
      png ? "image/png" : "image/jpeg",
    );
  }
  await mutate((s) => {
    s.retours = {
      ...(s.retours ?? {}),
      [id]: {
        id,
        type: input.type,
        texte: input.texte.trim(),
        photo,
        auteurUid: uid,
        auteurNom: input.auteurNom.trim(),
        createdAt: Date.now(),
        statut: "nouveau",
        contexte: input.contexte,
      },
    };
  });
  return id;
}

export async function traiterRetour(
  id: string,
  statut: StatutRetour,
  reponse?: string | null,
): Promise<void> {
  await mutate((s) => {
    const r = s.retours?.[id];
    if (!r) return;
    r.statut = statut;
    if (reponse !== undefined) r.reponse = reponse?.trim() || null;
    r.traiteLe = Date.now();
  });
}

export async function effacerRetour(id: string): Promise<void> {
  await mutate((s) => {
    if (s.retours) delete s.retours[id];
  });
}
