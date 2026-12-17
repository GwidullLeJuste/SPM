/**
 * Arrêt de travail d'une absence (absencesPrive/{id}.justificatif, fichier rangé sous
 * absences/{uid}/{id}/…). Fonction pure : quel fichier effacer après une écriture.
 */
import { cheminSous } from '../shared/chemins';

type Prive = { uid?: unknown; justificatif?: { path?: unknown } | null; [k: string]: unknown } | null | undefined;

/**
 * Chemin de l'ancien arrêt à effacer de Storage : partie privée supprimée, arrêt retiré
 * ou remplacé. Seulement un fichier rangé sous absences/{uid}/{id}/ (jamais ailleurs).
 */
export function arretAEffacer(id: string, avant: Prive, apres: Prive): string | null {
  const path = avant?.justificatif?.path;
  if (typeof path !== 'string' || typeof avant?.uid !== 'string' || !avant.uid) return null;
  if (/[/\\]/.test(id) || /[/\\]/.test(avant.uid)) return null;
  if (!cheminSous(path, `absences/${avant.uid}/${id}/`)) return null;
  if (apres?.justificatif?.path === path) return null; // toujours joint
  return path;
}
