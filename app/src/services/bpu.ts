/**
 * BPU des bailleurs (collection bpu) : lecture pour tous les comptes, écriture admin.
 * Prix à part (bpuPrix), lus par le bureau seul (lib/prix).
 */
import {
  collection,
  type DocumentData,
  onSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";

import { bpuAvecPrix, type Prix } from "@/lib/prix";
import type { Bpu } from "@/types/models";

import { db } from "./firebase";
import { prixDuSnap, voitPrix } from "./prix";
import type { ErrorCallback } from "./workOrders";

function bpuFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData>,
): Bpu {
  return { lignes: [], ...(snap.data() as Partial<Bpu>), id: snap.id } as Bpu;
}

export function subscribeBpus(
  cb: (bpus: Bpu[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  let ferme = false;
  let bpus: Bpu[] | null = null;
  let prix: Map<string, Prix | null> | null = null;
  const fins: Unsubscribe[] = [];
  const emettre = () => {
    if (!ferme && bpus && prix)
      cb(bpus.map((b) => bpuAvecPrix(b, prix?.get(b.id))));
  };
  voitPrix().then(
    (oui) => {
      if (ferme) return;
      if (oui)
        fins.push(
          onSnapshot(
            collection(db, "bpuPrix"),
            (s) => {
              prix = new Map(s.docs.map((d) => [d.id, prixDuSnap(d)]));
              emettre();
            },
            (e) => onError?.(e),
          ),
        );
      else prix = new Map();
      fins.push(
        onSnapshot(
          collection(db, "bpu"),
          (s) => {
            bpus = s.docs.map(bpuFromSnapshot);
            emettre();
          },
          (e) => onError?.(e),
        ),
      );
    },
    (e) => {
      if (!ferme) onError?.(e);
    },
  );
  return () => {
    ferme = true;
    fins.forEach((f) => f());
  };
}
