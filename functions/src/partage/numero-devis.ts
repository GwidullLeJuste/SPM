// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Numéro de devis : « D » suivi d'un nombre, donné par l'application (+1 à chaque devis),
 * jamais tapé à la main. Le patron règle une fois le prochain numéro (Paramètres).
 */
export const NUMERO_DEVIS_MAX = 99_999_999;

export const formatNumeroDevis = (n: number): string => `D${n}`;

/** Texte saisi par le patron (« 1250 » ou « D1250 ») → nombre, ou null s'il n'est pas valable. */
export function lireProchainNumero(texte: string): number | null {
  const m = texte.trim().match(/^D?\s*(\d{1,8})$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= NUMERO_DEVIS_MAX ? n : null;
}

/** Prochain numéro conseillé : après le plus grand déjà donné (devis numérotés à la main compris). */
export function prochainApres(
  numeros: readonly (string | undefined | null)[],
): number | null {
  let max = 0;
  for (const t of numeros) {
    const m = t?.trim().match(/^D\s*(\d{1,8})$/i);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max ? max + 1 : null;
}
