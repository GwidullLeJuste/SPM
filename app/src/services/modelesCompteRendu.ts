/**
 * Comptes-rendus corrigés par le patron ou les secrétaires (collection modelesCompteRendu),
 * un par bailleur + combinaison de codes BPU. Lus par tous les comptes, écrits par le bureau.
 */
import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";

import type { ModeleCompteRendu } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { type ErrorCallback, stripUndefined } from "./workOrders";

export const MODELES_CR = "modelesCompteRendu";

export function subscribeModelesCompteRendu(
  cb: (modeles: ModeleCompteRendu[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    collection(db, MODELES_CR),
    (snap) =>
      cb(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<ModeleCompteRendu, "id">),
          id: d.id,
        })),
      ),
    (e) => onError?.(e),
  );
}

/** Enregistre (ou remplace) le compte-rendu corrigé pour ces codes. */
export async function enregistrerModeleCompteRendu(
  m: ModeleCompteRendu,
): Promise<void> {
  const { id, ...data } = m;
  await ecrireDoc({
    type: "set",
    chemin: `${MODELES_CR}/${id}`,
    data: stripUndefined(data),
  });
}
