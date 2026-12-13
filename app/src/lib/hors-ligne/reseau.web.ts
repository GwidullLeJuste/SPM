/** Navigateur : état du réseau d'après navigator.onLine. */
import { useSyncExternalStore } from "react";

const nav = () =>
  typeof navigator !== "undefined" ? navigator.onLine !== false : true;

export const enLigne = nav;

export function surChangementReseau(f: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
}

export function useEnLigne(): boolean {
  return useSyncExternalStore(surChangementReseau, nav, () => true);
}
