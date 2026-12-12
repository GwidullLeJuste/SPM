/** Aperçu avant impression (web) : une page HTML affichée dans l'application, à imprimer ou enregistrer en PDF. */
export type PrintDoc = { html: string; title: string };

type Listener = (d: PrintDoc | null) => void;
const listeners = new Set<Listener>();

export function showPrint(d: PrintDoc | null): void {
  listeners.forEach((l) => l(d));
}

export function onShowPrint(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
