/**
 * Choix d'un bon à planifier depuis l'Agenda : bons pas encore faits, triés par
 * secteur (ville), puis résidence, puis échéance. Logique pure.
 */
import type { WorkOrder } from "@/types/models";

import { normalizeSearch } from "./annuaire";
import { bonRef, locataireLabel } from "./bonLabels";

/** Statuts « pas encore fait » */
export const A_FAIRE: readonly WorkOrder["status"][] = [
  "a_planifier",
  "planifie",
  "en_cours",
  "devis_a_faire",
];

export interface ResidenceGroup {
  residence: string;
  bons: WorkOrder[];
}
export interface SecteurGroup {
  ville: string;
  count: number;
  residences: ResidenceGroup[];
}

const collator = new Intl.Collator("fr", {
  sensitivity: "base",
  numeric: true,
});

export function bonSearchText(wo: WorkOrder): string {
  return normalizeSearch(
    wo.numeroBon,
    bonRef(wo),
    wo.bailleur,
    wo.residence,
    wo.adresse?.rue,
    wo.adresse?.ville,
    locataireLabel(wo),
    wo.objet,
  );
}

export function groupBons(
  bons: WorkOrder[],
  opts: { q?: string; sansRdv?: boolean } = {},
): SecteurGroup[] {
  const words = normalizeSearch(opts.q).split(/\s+/).filter(Boolean);
  const list = bons.filter(
    (wo) =>
      A_FAIRE.includes(wo.status) &&
      (!opts.sansRdv || !wo.rdv) &&
      (words.length === 0 || words.every((w) => bonSearchText(wo).includes(w))),
  );
  const villes = new Map<string, Map<string, WorkOrder[]>>();
  for (const wo of list) {
    const ville = wo.adresse?.ville?.trim() || "Sans ville";
    const res = wo.residence?.trim() || "Sans résidence";
    const m = villes.get(ville) ?? new Map<string, WorkOrder[]>();
    m.set(res, [...(m.get(res) ?? []), wo]);
    villes.set(ville, m);
  }
  const byDue = (a: WorkOrder, b: WorkOrder) =>
    (a.dateEcheance ?? "9").localeCompare(b.dateEcheance ?? "9");
  return [...villes.entries()]
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([ville, m]) => {
      const residences = [...m.entries()]
        .sort(([a], [b]) => collator.compare(a, b))
        .map(([residence, list]) => ({ residence, bons: list.sort(byDue) }));
      return {
        ville,
        count: residences.reduce((n, r) => n + r.bons.length, 0),
        residences,
      };
    });
}
