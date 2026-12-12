/** Couleur et initiales des techniciens assignés à un bon (accent visuel par personne). */
import type { AppUser } from '@/types/models';

/** Couleurs proposées pour un technicien (Compte et affichage, patron). */
export const PALETTE_TECH = [
  '#1F6FEB',
  '#E8590C',
  '#2F9E44',
  '#8E24AA',
  '#D81B60',
  '#00897B',
  '#E53935',
  '#3949AB',
  '#6D4C41',
  '#546E7A',
] as const;

type Personne = Pick<AppUser, 'uid' | 'displayName' | 'color'>;

/** Les personnes assignées, dans l'ordre, celles inconnues ignorées. */
export function techsDuBon(assignedTo: readonly string[], users: ReadonlyMap<string, Personne>): Personne[] {
  return assignedTo.map((u) => users.get(u)).filter((u): u is Personne => !!u);
}

/** Couleur d'accent d'un bon : celle du premier technicien assigné qui en a une. */
export function couleurBon(assignedTo: readonly string[], users: ReadonlyMap<string, Personne>): string | null {
  return techsDuBon(assignedTo, users).find((u) => u.color)?.color ?? null;
}

/** « Ludwig » → « L » ; « Jean Martin » → « JM » */
export function initiales(nom: string): string {
  const mots = nom.trim().split(/[\s-]+/).filter(Boolean);
  if (!mots.length) return '?';
  return (mots.length === 1 ? mots[0][0] : mots[0][0] + mots[mots.length - 1][0]).toUpperCase();
}
