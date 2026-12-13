import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * Web : vrai quand l'utilisateur navigue au clavier (Tab). Sert à n'afficher l'anneau de focus
 * que pour le clavier, pas après un clic. Toujours faux sur mobile.
 */
let keyboard = false;
const listeners = new Set<() => void>();

if (Platform.OS === "web" && typeof window !== "undefined") {
  const set = (value: boolean) => {
    if (keyboard !== value) {
      keyboard = value;
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.key === "Tab" ||
        e.key.startsWith("Arrow") ||
        e.key === "Enter" ||
        e.key === " "
      )
        set(true);
    },
    true,
  );
  window.addEventListener("pointerdown", () => set(false), true);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useKeyboardNavigation(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => keyboard,
    () => false,
  );
}
