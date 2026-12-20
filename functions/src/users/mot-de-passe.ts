import { randomInt } from 'node:crypto';

/** Lettres et chiffres sans confusion possible (pas de 0/O, 1/I/L). */
export const ALPHABET_TEMPORAIRE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Mot de passe temporaire lisible, à dicter au téléphone : « K7PQ-M3XR ».
 * 8 signes tirés au hasard (31^8 ≈ 850 milliards), à changer à la connexion suivante.
 */
export function motDePasseTemporaire(tirage: (max: number) => number = randomInt): string {
  let s = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) s += '-';
    s += ALPHABET_TEMPORAIRE[tirage(ALPHABET_TEMPORAIRE.length)];
  }
  return s;
}

/**
 * Qui peut donner un mot de passe temporaire : un patron, à un autre compte que le sien
 * (pour le sien, il le change dans « Mon compte »). Renvoie le refus, ou null si permis.
 */
export function refusMotDePasseTemporaire(
  appelant: string,
  cible: string,
  cibleDesactivee: boolean,
  claimsCible: Record<string, unknown> = {},
): string | null {
  if (appelant === cible) return 'Pour votre propre compte, changez votre mot de passe dans « Mon compte ».';
  if (cibleDesactivee) return 'Ce compte est désactivé. Réactivez-le d’abord.';
  // Compte qui lit les plantages : personne d'autre ne doit pouvoir s'y connecter (N4)
  if (claimsCible.voitPlantages === true)
    return 'Ce compte lit les plantages : son mot de passe se change seulement par la personne elle-même.';
  return null;
}
