/** Coche de réussite au centre de l'écran (« Attestation validée »), qui disparaît seule. */
type Listener = (message: string) => void;
const listeners = new Set<Listener>();

export function onCoche(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function montrerCoche(message: string): void {
  listeners.forEach((l) => l(message));
}
