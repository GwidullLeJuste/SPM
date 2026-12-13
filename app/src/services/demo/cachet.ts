/**
 * MODE DÉMO — cachet servi avec l'aperçu (cachet/cachet.jpg à côté de l'application), jamais
 * dans le code source ; un cachet remplacé dans la démo reste dans le navigateur.
 */
import { getState } from "./store";
import { getDownloadUrl, uploadLocalFile } from "./uploads";

export const CACHET_PATH = "parametres/cachet.jpg";
export const CACHET_MAX_OCTETS = 2 * 1024 * 1024;

const base = () => (globalThis as { __B?: string }).__B ?? "/";

export async function getCachetUrl(): Promise<string | null> {
  if (getState().files[CACHET_PATH]) {
    try {
      return await getDownloadUrl(CACHET_PATH);
    } catch {
      // cachet de l'aperçu
    }
  }
  try {
    const url = `${base()}cachet/cachet.jpg`;
    const res = await fetch(url, { method: "HEAD" });
    return res.ok ? url : null;
  } catch {
    return null;
  }
}

export async function remplacerCachet(
  localUri: string,
  contentType: "image/jpeg" | "image/png",
): Promise<void> {
  await uploadLocalFile(localUri, CACHET_PATH, contentType);
}
