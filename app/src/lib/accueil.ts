/**
 * Listes des boutons de l'Accueil : bons non intervenus, interventions non faites,
 * attestations et devis non traités (finalisés, pas encore envoyés), notes de frais à traiter.
 */
import { daysLate, isOverdue } from "@/lib/dates";
import type { Expense, Report, ReportType, WorkOrder } from "@/types/models";

/** Statuts d'un bon où l'intervention n'est pas encore faite */
const NON_INTERVENU: WorkOrder["status"][] = [
  "a_planifier",
  "planifie",
  "en_cours",
  "devis_a_faire",
];

/** Rang de priorité : 0 urgence, 1 en retard, 2 le reste */
export function rangPriorite(wo: WorkOrder, todayIso: string): number {
  if (wo.urgence) return 0;
  if (isOverdue(wo, todayIso)) return 1;
  return 2;
}

/**
 * Tous les bons non intervenus, par priorité : urgences, puis retards (le plus en retard d'abord),
 * puis échéance la plus proche (sans échéance à la fin).
 */
export function bonsNonIntervenus(
  bons: WorkOrder[],
  todayIso: string,
): WorkOrder[] {
  return bons
    .filter((w) => NON_INTERVENU.includes(w.status))
    .sort((a, b) => {
      const ra = rangPriorite(a, todayIso);
      const rb = rangPriorite(b, todayIso);
      if (ra !== rb) return ra - rb;
      if (ra === 1) return daysLate(b, todayIso) - daysLate(a, todayIso);
      const ea = a.dateEcheance ?? "9999";
      const eb = b.dateEcheance ?? "9999";
      if (ea !== eb) return ea < eb ? -1 : 1;
      return a.dateEmission < b.dateEmission
        ? -1
        : a.dateEmission > b.dateEmission
          ? 1
          : 0;
    });
}

/** Interventions placées sur le planning et pas encore faites, de la plus ancienne à la plus lointaine */
export function interventionsNonFaites(bons: WorkOrder[]): WorkOrder[] {
  return bons
    .filter(
      (w) =>
        w.rdv &&
        (w.status === "planifie" ||
          w.status === "en_cours" ||
          w.status === "a_planifier"),
    )
    .sort((a, b) => (a.rdv?.start ?? 0) - (b.rdv?.start ?? 0));
}

/** Documents finalisés pas encore envoyés au bailleur (jamais les brouillons), les plus anciens d'abord */
export function documentsNonTraites(
  reports: Report[],
  type: ReportType,
  uid?: string | null,
): Report[] {
  return reports
    .filter((r) => r.type === type && r.status === "finalise")
    .filter((r) => !uid || r.authorId === uid || r.intervenant?.uid === uid)
    .sort((a, b) => a.updatedAt - b.updatedAt);
}

/** Factures envoyées et pas encore vues par la comptabilité */
export function fraisATraiter(expenses: Expense[]): Expense[] {
  return expenses
    .filter((e) => e.status === "a_traiter")
    .sort((a, b) => a.createdAt - b.createdAt);
}
