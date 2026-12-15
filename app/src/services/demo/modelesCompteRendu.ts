/**
 * MODE DÉMO — remplace services/modelesCompteRendu.ts.
 */
import type { Unsubscribe } from "firebase/firestore";

import type { ModeleCompteRendu } from "@/types/models";

import { clone, mutate, watch } from "./store";
import type { ErrorCallback } from "./workOrders";

export const MODELES_CR = "modelesCompteRendu";

export function subscribeModelesCompteRendu(
  cb: (modeles: ModeleCompteRendu[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => Object.values(s.modelesCompteRendu ?? {}), cb);
}

export async function enregistrerModeleCompteRendu(
  m: ModeleCompteRendu,
): Promise<void> {
  await mutate((s) => {
    s.modelesCompteRendu ??= {};
    s.modelesCompteRendu[m.id] = clone(m);
  });
}
