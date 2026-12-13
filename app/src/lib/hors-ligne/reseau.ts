/** État du réseau (téléphone) : en ligne ou non, avec abonnement aux changements. */
import * as Network from "expo-network";
import { useSyncExternalStore } from "react";

let enLigneActuel = true;
const abonnes = new Set<() => void>();

function maj(v: boolean) {
  if (v === enLigneActuel) return;
  enLigneActuel = v;
  abonnes.forEach((f) => f());
}

const lireEtat = (s: Network.NetworkState) =>
  s.isConnected !== false && s.isInternetReachable !== false;

try {
  void Network.getNetworkStateAsync()
    .then((s) => maj(lireEtat(s)))
    .catch(() => undefined);
  Network.addNetworkStateListener((s) => maj(lireEtat(s)));
} catch {
  // module absent : considéré en ligne
}

export const enLigne = () => enLigneActuel;

export function surChangementReseau(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

export function useEnLigne(): boolean {
  return useSyncExternalStore(surChangementReseau, enLigne, enLigne);
}
