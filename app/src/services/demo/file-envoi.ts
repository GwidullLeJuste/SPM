/** Démo : pas de file d'envoi (les données restent dans le navigateur). */
import type { Donnees, Op } from "@/lib/hors-ligne/logique";

export async function vider(): Promise<void> {}
export async function initialiser(): Promise<void> {}
export async function ecrireDoc(_o: {
  type: "set" | "update" | "delete";
  chemin: string;
  data?: Donnees;
  merge?: boolean;
  garde?: Donnees;
  perdu?: { uid: string; nom: string };
}): Promise<void> {}
export async function envoyerFichierPlusTard(
  _localUri: string,
  chemin: string,
  _contentType: string,
): Promise<string> {
  return chemin;
}
export function fichierEnAttente(_chemin: string): string | null {
  return null;
}
export const opsEnAttente = (): readonly Op[] => [];
export function useEnAttente(): number {
  return 0;
}
export const surChangementFile = (_f: () => void) => () => undefined;
export function oublierTout(): void {}
