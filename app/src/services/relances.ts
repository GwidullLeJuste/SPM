/**
 * Demandes de remboursement des techniciens (collection relancesRemboursement/{uid}).
 * Le technicien crée la sienne ; la Cloud Function notifierRelance prévient le bureau.
 */
import {
  collection,
  doc,
  type FirestoreError,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";

import type { RelanceRemboursement } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { type ErrorCallback, requireUid } from "./workOrders";

export const RELANCES = "relancesRemboursement";

/** `uid` : seulement la sienne (technicien) ; null : toutes (patron, secrétaires). */
export function subscribeRelances(
  uid: string | null,
  cb: (l: RelanceRemboursement[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const ko = (e: FirestoreError) => onError?.(e);
  if (uid)
    return onSnapshot(
      doc(db, RELANCES, uid),
      (s) =>
        cb(
          s.exists()
            ? [{ ...(s.data() as Omit<RelanceRemboursement, "id">), id: s.id }]
            : [],
        ),
      ko,
    );
  return onSnapshot(
    collection(db, RELANCES),
    (s) =>
      cb(
        s.docs.map((d) => ({
          ...(d.data() as Omit<RelanceRemboursement, "id">),
          id: d.id,
        })),
      ),
    ko,
  );
}

/** Une relance au plus par heure (règle Firestore) */
export const RELANCE_DELAI_MS = 60 * 60_000;

/**
 * Demande (ou relance) le remboursement. `dejaDemandee` : une demande existe déjà, son nom
 * n'est pas réécrit (les règles le figent après la création).
 */
export async function demanderRemboursement(
  authorName: string,
  total: number,
  nombre: number,
  dejaDemandee = false,
): Promise<void> {
  const uid = requireUid();
  const demandeLe = Date.now();
  await ecrireDoc(
    dejaDemandee
      ? {
          type: "set",
          merge: true,
          chemin: `${RELANCES}/${uid}`,
          data: { total, nombre, demandeLe },
        }
      : {
          type: "set",
          chemin: `${RELANCES}/${uid}`,
          data: { authorId: uid, authorName, total, nombre, demandeLe },
        },
  );
}

/** Une fois remboursé (bureau) */
export async function retirerRelance(authorId: string): Promise<void> {
  requireUid();
  await ecrireDoc({ type: "delete", chemin: `${RELANCES}/${authorId}` });
}
