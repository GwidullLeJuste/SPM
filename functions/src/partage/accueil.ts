// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Listes des boutons de l'Accueil : bons non intervenus, interventions non faites,
 * attestations et devis non traités (finalisés, pas encore envoyés), notes de frais à traiter.
 */
import { daysLate, isOverdue } from "./dates";
import { documentsDuBon } from "./liens";
import type { Expense, Report, ReportType, WorkOrder } from "./models";

/** Statuts d'un bon où l'intervention n'est pas encore faite */
const NON_INTERVENU: WorkOrder["status"][] = [
  "a_planifier",
  "planifie",
  "en_cours",
  "devis_a_faire",
];

/** Rang de priorité : 0 urgence, 1 en retard, 2 le reste */
function rangPriorite(wo: WorkOrder, todayIso: string): number {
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

/**
 * Bureau : interventions d'hier ou d'avant sans qu'on soit intervenu (bon toujours
 * au planning, aucune attestation) ; celles d'aujourd'hui n'y sont jamais (choix de
 * Ludwig 17/12). Une intervention reportée a un nouveau rendez-vous : elle n'y est
 * plus tant que sa nouvelle date n'est pas passée.
 * Les plus anciennes d'abord.
 */
export function interventionsPasseesNonFaites(
  bons: WorkOrder[],
  reports: Report[],
  now: number,
): WorkOrder[] {
  const minuit = new Date(now);
  minuit.setHours(0, 0, 0, 0);
  const debutDuJour = minuit.getTime();
  return interventionsNonFaites(bons).filter(
    (w) =>
      (w.rdv!.end ?? w.rdv!.start) < debutDuJour &&
      !documentsDuBon(w, reports).some((r) => r.type === "attestation"),
  );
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

/**
 * Technicien : ses interventions sans aucune attestation (lien par le bon ou par son n°) :
 * bons terminés, et bons restés au planning dont le rendez-vous était hier ou avant
 * (bouton « Terminé » oublié ; ceux du jour restent dans la journée). Les plus anciens d'abord.
 */
export function interventionsSansAttestation(
  bons: WorkOrder[],
  reports: Report[],
  uid: string,
  now: number,
): WorkOrder[] {
  const minuit = new Date(now);
  minuit.setHours(0, 0, 0, 0);
  const passees = new Set(
    interventionsNonFaites(bons)
      .filter((w) => (w.rdv!.end ?? w.rdv!.start) < minuit.getTime())
      .map((w) => w.id),
  );
  return bons
    .filter(
      (w) =>
        (w.status === "termine" || passees.has(w.id)) &&
        w.assignedTo.includes(uid),
    )
    .filter(
      (w) => !documentsDuBon(w, reports).some((r) => r.type === "attestation"),
    )
    .sort(
      (a, b) => (a.rdv?.start ?? a.updatedAt) - (b.rdv?.start ?? b.updatedAt),
    );
}

/** Brouillons d'un type dont la personne est l'auteur ou l'intervenant, les plus anciens d'abord */
export function brouillons(
  reports: Report[],
  type: ReportType,
  uid: string,
): Report[] {
  return reports
    .filter((r) => r.type === type && r.status === "brouillon")
    .filter((r) => r.authorId === uid || r.intervenant?.uid === uid)
    .sort((a, b) => a.updatedAt - b.updatedAt);
}

/** Factures payées de sa poche par la personne et pas encore remboursées, les plus anciennes d'abord */
export function avancesNonRemboursees(
  expenses: Expense[],
  uid: string,
): Expense[] {
  return expenses
    .filter(
      (e) =>
        e.authorId === uid &&
        e.paymentMethod === "avance_ouvrier" &&
        // Même règle que l'écran Factures (montantDu) : ni remboursée, ni refusée, ni bon de
        // livraison ; une avance au montant pas encore lu (0) reste visible
        e.nature !== "bon_livraison" &&
        e.status !== "rembourse" &&
        e.status !== "refuse",
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
