/**
 * Regroupements des bons par ville (secteur d'intervention) — logique pure.
 */
import type { WorkOrder } from "@/types/models";

import {
  daysLate,
  daysUntilDue,
  type DateInput,
  isOpen,
  isOverdue,
} from "./dates";

export interface CityGroup<T extends WorkOrder = WorkOrder> {
  /** Ville telle qu'affichée (première orthographe rencontrée) */
  ville: string;
  /** Clé normalisée (minuscules, sans accents ni tirets) */
  key: string;
  count: number;
  items: T[];
}

const SANS_VILLE = "Ville inconnue";

/** Clé de regroupement : sans espaces superflus, casse, accents, tirets ni apostrophes. */
export function normalizeVille(ville: string | null | undefined): string {
  return (ville ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[-'’_.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const collator = new Intl.Collator("fr", { sensitivity: "base" });

function compareEcheance(a: WorkOrder, b: WorkOrder): number {
  // Échéances les plus proches d'abord, bons sans échéance à la fin
  if (a.dateEcheance === b.dateEcheance)
    return collator.compare(a.numeroBon, b.numeroBon);
  if (!a.dateEcheance) return 1;
  if (!b.dateEcheance) return -1;
  return a.dateEcheance < b.dateEcheance ? -1 : 1;
}

function groupBy<T extends WorkOrder>(
  items: T[],
  sortItems: (a: T, b: T) => number,
): CityGroup<T>[] {
  const groups = new Map<string, CityGroup<T>>();
  for (const wo of items) {
    const original = wo.adresse?.ville?.trim().replace(/\s+/g, " ") ?? "";
    const key = normalizeVille(original);
    let g = groups.get(key);
    if (!g) {
      g = { ville: original || SANS_VILLE, key, count: 0, items: [] };
      groups.set(key, g);
    }
    g.items.push(wo);
    g.count++;
  }
  const result = [...groups.values()];
  for (const g of result) g.items.sort(sortItems);
  return result.sort((a, b) => {
    // « Ville inconnue » en dernier
    if (!a.key !== !b.key) return a.key ? -1 : 1;
    return a.ville.localeCompare(b.ville, "fr", { sensitivity: "base" });
  });
}

/** Bons en retard regroupés par ville (tri alphabétique français), les plus en retard d'abord. */
export function groupOverdueByCity<T extends WorkOrder>(
  workOrders: T[],
  today: DateInput = new Date(),
): CityGroup<T>[] {
  const late = workOrders.filter((wo) => isOverdue(wo, today));
  return groupBy(
    late,
    (a, b) => daysLate(b, today) - daysLate(a, today) || compareEcheance(a, b),
  );
}

/** Tous les bons ouverts regroupés par ville, échéance la plus proche d'abord. */
export function groupByCity<T extends WorkOrder>(
  workOrders: T[],
): CityGroup<T>[] {
  return groupBy(workOrders.filter(isOpen), compareEcheance);
}

/**
 * Bons ouverts dont l'échéance tombe dans les `days` prochains jours (aujourd'hui inclus),
 * hors bons déjà en retard ; triés par échéance.
 */
export function dueSoon<T extends WorkOrder>(
  workOrders: T[],
  today: DateInput = new Date(),
  days = 3,
): T[] {
  return workOrders
    .filter((wo) => {
      if (!isOpen(wo)) return false;
      const d = daysUntilDue(wo, today);
      return d !== null && d >= 0 && d <= days;
    })
    .sort(compareEcheance);
}
