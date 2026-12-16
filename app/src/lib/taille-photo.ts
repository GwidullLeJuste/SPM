/** Plus grand côté d'une photo envoyée, en pixels */
export const COTE_MAX_PHOTO = 1600;

/**
 * Nouvelle taille d'une photo trop grande (le plus grand côté à COTE_MAX_PHOTO),
 * ou null si elle est déjà assez petite ou si sa taille est inconnue.
 */
export function tailleReduite(
  width: number | undefined,
  height: number | undefined,
): { width: number } | { height: number } | null {
  if (!width || !height) return null;
  if (Math.max(width, height) <= COTE_MAX_PHOTO) return null;
  return width >= height ? { width: COTE_MAX_PHOTO } : { height: COTE_MAX_PHOTO };
}
