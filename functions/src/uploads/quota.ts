/** Volume des envois temporaires (uploads/) par compte et par jour (F4). Fonction pure, testée. */
export const QUOTA_OCTETS_JOUR = 1024 ** 3;

export type VolumeDuJour = { jour: string; octets: number };

/** Un fichier de plus : le garder ? Un fichier refusé (donc effacé) ne compte pas. */
export function ajouterEnvoi(
  avant: { jour?: unknown; octets?: unknown } | undefined,
  taille: number,
  maintenant: number,
): { garder: boolean; compte: VolumeDuJour } {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const deja = avant?.jour === jour && typeof avant.octets === "number" ? avant.octets : 0;
  const garder = deja + taille <= QUOTA_OCTETS_JOUR;
  return { garder, compte: { jour, octets: garder ? deja + taille : deja } };
}
