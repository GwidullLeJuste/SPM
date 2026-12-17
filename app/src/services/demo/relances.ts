/** MODE DÉMO — remplace services/relances.ts (mêmes exports, données en mémoire). */
import type { Unsubscribe } from "firebase/firestore";

import type { RelanceRemboursement } from "@/types/models";

import { mutate, watch } from "./store";
import { type ErrorCallback, requireUid } from "./workOrders";

export const RELANCES = "relancesRemboursement";

export function subscribeRelances(
  uid: string | null,
  cb: (l: RelanceRemboursement[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.relances ?? {}).filter((r) => !uid || r.authorId === uid),
    cb,
  );
}

export const RELANCE_DELAI_MS = 60 * 60_000;

export async function demanderRemboursement(
  authorName: string,
  total: number,
  nombre: number,
  _dejaDemandee = false,
): Promise<void> {
  const uid = requireUid();
  await mutate((s) => {
    s.relances = {
      ...(s.relances ?? {}),
      [uid]: {
        id: uid,
        authorId: uid,
        authorName: s.relances?.[uid]?.authorName ?? authorName,
        total,
        nombre,
        demandeLe: Date.now(),
      },
    };
  });
}

export async function retirerRelance(authorId: string): Promise<void> {
  await mutate((s) => {
    if (s.relances) delete s.relances[authorId];
  });
}
