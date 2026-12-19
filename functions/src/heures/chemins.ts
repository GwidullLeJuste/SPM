/** Où ranger le décompte Excel, et quels exercices (octobre → septembre) une période touche. */
import { debutExercice } from "../partage/heures-excel";

/** Chemin du fichier Excel d'un technicien pour l'exercice qui commence en octobre `debut` */
export function cheminDecompte(uid: string, debut: number): string {
  return `heures/${uid}/decompte-${debut}-${debut + 1}.xlsx`;
}

/** Exercices (année d'octobre) touchés par une période du `du` au `au` (yyyy-mm-dd) */
export function exercicesTouches(du: string, au: string, now = Date.now()): number[] {
  const res = new Set<number>();
  const [a1, m1] = du.split("-").map(Number);
  const [a2, m2] = au.split("-").map(Number);
  // Dates saisies par le technicien : seulement les exercices de 3 ans avant à 1 an après
  // (sinon une absence sur des siècles referait des milliers de fichiers Excel)
  const y = new Date(now).getUTCFullYear();
  const debut = Math.max(a1 * 12 + m1 - 1, (y - 3) * 12 + 9);
  const fin = Math.min(a2 * 12 + m2 - 1, (y + 2) * 12 + 8);
  for (let t = debut; t <= fin; t++)
    res.add(debutExercice(Math.floor(t / 12), (t % 12) + 1));
  return [...res].sort();
}
