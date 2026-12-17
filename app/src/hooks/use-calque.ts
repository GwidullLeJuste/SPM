/**
 * Web seulement : conteneur plein écran pour une fenêtre qui doit passer au-dessus de tout,
 * y compris des fiches déjà ouvertes. Un nouveau conteneur est créé à chaque ouverture
 * (au moment de l'événement), puis ajouté en dernier dans la page tant qu'il est affiché.
 */
import { useEffect } from "react";

export function nouveauCalque(
  style: Partial<Record<keyof CSSStyleDeclaration, string>> = {
    position: "fixed",
    inset: "0",
    zIndex: "2147483000",
    display: "flex",
  },
): HTMLElement {
  const el = document.createElement("div");
  Object.assign(el.style, style);
  return el;
}

/** Met le calque dans la page tant qu'il est affiché, puis l'enlève. */
export function useCalque(layer: HTMLElement | null) {
  useEffect(() => {
    if (!layer) return;
    document.body.appendChild(layer);
    return () => layer.remove();
  }, [layer]);
}
