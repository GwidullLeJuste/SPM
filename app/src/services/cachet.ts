/**
 * Cachet de l'entreprise, ajouté aux attestations PDF.
 * Image déposée par le patron dans le stockage (parametres/cachet.jpg) ;
 * jamais dans le code source.
 */
import { getDownloadUrl } from './uploads';

export const CACHET_PATH = 'parametres/cachet.jpg';

/** Adresse de l'image du cachet, ou null s'il n'a pas encore été déposé. */
export async function getCachetUrl(): Promise<string | null> {
  try {
    return await getDownloadUrl(CACHET_PATH);
  } catch {
    return null;
  }
}
