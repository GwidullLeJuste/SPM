/**
 * Visionneuse intégrée : ouvre un PDF ou une image dans l'application (web).
 * Les nouveaux onglets sont bloqués quand l'app tourne dans un cadre protégé
 * (aperçu en ligne) et les adresses blob:/data: ne s'ouvrent pas dans un onglet.
 */
export type ViewedFile = { url: string; name: string };

type Listener = (f: ViewedFile | null) => void;
const listeners = new Set<Listener>();

export function showFile(file: ViewedFile | null): void {
  listeners.forEach((l) => l(file));
}

export function onShowFile(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** « sources/wo-1/BT-2026.pdf » → « BT-2026.pdf » */
export function fileLabel(path: string): string {
  const last = path.split('?')[0].split('/').pop() ?? path;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}
