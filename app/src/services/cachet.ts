/**
 * Cachet de l'entreprise, ajouté aux attestations PDF.
 * Image déposée par le patron dans le stockage (parametres/cachet.jpg) ; jamais dans le code source.
 * Le serveur n'accepte qu'une image JPEG ou PNG de 2 Mo au plus, du patron, mot de passe retapé.
 */
import { getDownloadUrl, uploadLocalFile } from "./uploads";

export const CACHET_PATH = "parametres/cachet.jpg";
export const CACHET_MAX_OCTETS = 2 * 1024 * 1024;

/** Adresse de l'image du cachet, ou null s'il n'a pas encore été déposé. */
export async function getCachetUrl(): Promise<string | null> {
  try {
    return await getDownloadUrl(CACHET_PATH);
  } catch {
    return null;
  }
}

/** Remplace le cachet (patron, après confirmation du mot de passe). */
export async function remplacerCachet(
  localUri: string,
  contentType: "image/jpeg" | "image/png",
): Promise<void> {
  await uploadLocalFile(localUri, CACHET_PATH, contentType);
}
