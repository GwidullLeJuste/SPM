/**
 * Bons à planifier rangés par ville, puis dans chaque ville par secteur : un secteur
 * regroupe les bons qui ont le même gestionnaire.
 */
import type { WorkOrder } from "@/types/models";

export type GroupeVille = {
  ville: string;
  total: number;
  secteurs: { gestionnaire: string; bons: WorkOrder[] }[];
};

const cle = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function grouperAPlanifier(
  bons: readonly WorkOrder[],
  gestionnaireDe: (wo: WorkOrder) => string | null | undefined,
): GroupeVille[] {
  const villes = new Map<
    string,
    {
      ville: string;
      secteurs: Map<string, { gestionnaire: string; bons: WorkOrder[] }>;
    }
  >();
  for (const wo of bons) {
    const ville = wo.adresse?.ville?.trim() || "Sans ville";
    const kv = cle(ville);
    if (!villes.has(kv)) villes.set(kv, { ville, secteurs: new Map() });
    const g = villes.get(kv)!;
    const gest = gestionnaireDe(wo)?.trim() ?? "";
    const ks = cle(gest);
    if (!g.secteurs.has(ks))
      g.secteurs.set(ks, { gestionnaire: gest, bons: [] });
    g.secteurs.get(ks)!.bons.push(wo);
  }
  const sansEnDernier = (a: string, b: string, sans: string) =>
    a === sans ? 1 : b === sans ? -1 : a.localeCompare(b, "fr");
  return [...villes.values()]
    .map((g) => ({
      ville: g.ville,
      total: [...g.secteurs.values()].reduce((t, s) => t + s.bons.length, 0),
      secteurs: [...g.secteurs.values()].sort((a, b) =>
        sansEnDernier(a.gestionnaire, b.gestionnaire, ""),
      ),
    }))
    .sort((a, b) => sansEnDernier(a.ville, b.ville, "Sans ville"));
}
