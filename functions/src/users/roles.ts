import type { Role } from '../shared/models';

export const ROLES = ['admin', 'ouvrier', 'secretaire'] as const satisfies readonly Role[];

/** Libellé lisible d'un rôle, utilisé dans les e-mails. */
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'administrateur',
  ouvrier: 'ouvrier',
  secretaire: 'secrétaire',
};

export function roleLabel(role: Role): string {
  return ROLE_LABELS[role] ?? role;
}

/**
 * Palette de couleurs bien distinctes pour le calendrier
 * (lisibles avec un texte blanc, différenciables entre elles).
 */
export const USER_COLOR_PALETTE = [
  '#1E88E5', // bleu
  '#E53935', // rouge
  '#43A047', // vert
  '#FB8C00', // orange
  '#8E24AA', // violet
  '#00897B', // sarcelle
  '#D81B60', // rose
  '#6D4C41', // marron
  '#3949AB', // indigo
  '#7CB342', // vert clair
  '#F4511E', // orange foncé
  '#546E7A', // gris bleu
] as const;

/**
 * Choisit la couleur de la palette la moins utilisée parmi les couleurs
 * déjà attribuées (en cas d'égalité, la première dans l'ordre de la palette).
 */
export function pickUserColor(usedColors: ReadonlyArray<string | null | undefined>): string {
  const counts = new Map<string, number>(USER_COLOR_PALETTE.map((c) => [c, 0]));
  for (const c of usedColors) {
    if (!c) continue;
    const key = c.toUpperCase();
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: string = USER_COLOR_PALETTE[0];
  let bestCount = Infinity;
  for (const c of USER_COLOR_PALETTE) {
    const n = counts.get(c) ?? 0;
    if (n < bestCount) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}
