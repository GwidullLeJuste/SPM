/** Où ranger le décompte Excel, et quels exercices (octobre → septembre) une période touche. */
import { debutExercice } from "../partage/heures-excel";

/** Chemin du fichier Excel d'un technicien pour l'exercice qui commence en octobre `debut` */
export function cheminDecompte(uid: string, debut: number): string {
  return `heures/${uid}/decompte-${debut}-${debut + 1}.xlsx`;
}

/** Exercices (année d'octobre) touchés par une période du `du` au `au` (yyyy-mm-dd) */
export function exercicesTouches(du: string, au: string): number[] {
  const res = new Set<number>();
  const [a1, m1] = du.split("-").map(Number);
  const [a2, m2] = au.split("-").map(Number);
  for (let t = a1 * 12 + m1 - 1; t <= a2 * 12 + m2 - 1; t++)
    res.add(debutExercice(Math.floor(t / 12), (t % 12) + 1));
  return [...res].sort();
}
