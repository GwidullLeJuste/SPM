/**
 * MODE DÉMO — cachet servi avec l'aperçu (cachet/cachet.jpg à côté de l'application),
 * jamais dans le code source.
 */
export const CACHET_PATH = 'parametres/cachet.jpg';

const base = () => (globalThis as { __B?: string }).__B ?? '/';

export async function getCachetUrl(): Promise<string | null> {
  try {
    const url = `${base()}cachet/cachet.jpg`;
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok ? url : null;
  } catch {
    return null;
  }
}
