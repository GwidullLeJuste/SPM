/** MODE DÉMO — coordonnées servies avec l'aperçu (entreprise/entreprise.json), jamais dans le code. */
import { ENTREPRISE_DEFAUT, type Entreprise } from '@/constants/entreprise';

const base = () => (globalThis as { __B?: string }).__B ?? '/';

export async function getEntreprise(): Promise<Entreprise> {
  try {
    const res = await fetch(`${base()}entreprise/entreprise.json`);
    return res.ok ? { ...ENTREPRISE_DEFAUT, ...((await res.json()) as Partial<Entreprise>) } : ENTREPRISE_DEFAUT;
  } catch {
    return ENTREPRISE_DEFAUT;
  }
}
