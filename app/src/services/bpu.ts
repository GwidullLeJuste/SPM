/**
 * BPU des bailleurs (collection bpu) : lecture pour tous les comptes, écriture admin.
 */
import {
  collection,
  type DocumentData,
  onSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";

import type { Bpu } from "@/types/models";

import { db } from "./firebase";
import type { ErrorCallback } from "./workOrders";

export const BPU = "bpu";

export function bpuFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData>,
): Bpu {
  return { lignes: [], ...(snap.data() as Partial<Bpu>), id: snap.id } as Bpu;
}

export function subscribeBpus(
  cb: (bpus: Bpu[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    collection(db, BPU),
    (snap) => cb(snap.docs.map(bpuFromSnapshot)),
    (e) => onError?.(e),
  );
}
