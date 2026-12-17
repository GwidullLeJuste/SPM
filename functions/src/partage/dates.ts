// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Logique de dates pure (sans Firebase / React Native) — testée dans dates.test.ts.
 * Les dates « métier » sont des chaînes ISO locales yyyy-mm-dd.
 */
import { addDays } from "date-fns/addDays";
import { differenceInCalendarDays } from "date-fns/differenceInCalendarDays";
import { format } from "date-fns/format";
import { isValid } from "date-fns/isValid";
import { parseISO } from "date-fns/parseISO";

import { epochMsOuNull } from "./donnees-sures";
import type { WorkOrder, WorkOrderStatus } from "./models";

/** Statuts pour lesquels un bon n'est plus « ouvert » (ni en retard). */
const CLOSED_STATUSES: readonly WorkOrderStatus[] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
  "annule",
];

/** Statuts d'un bon encore ouvert. */
export const OPEN_STATUSES: readonly WorkOrderStatus[] = [
  "a_planifier",
  "planifie",
  "en_cours",
  "devis_a_faire",
];

/** Une date : objet Date, epoch ms ou chaîne ISO (yyyy-mm-dd ou date-heure complète). */
export type DateInput = Date | number | string;

/** Convertit une entrée en Date (les chaînes yyyy-mm-dd sont lues en heure locale). */
export function toDate(input: DateInput): Date {
  if (input instanceof Date) return input;
  if (typeof input === "number") return new Date(input);
  if (typeof input === "string") {
    const d = parseISO(input);
    if (isValid(d)) return d;
  }
  // Données anciennes ou importées : « 12/03/2024 », Timestamp Firestore… (sinon date invalide)
  return new Date(epochMsOuNull(input) ?? NaN);
}

/** Date locale au format ISO yyyy-mm-dd. */
export function toIsoDate(input: DateInput): string {
  return format(toDate(input), "yyyy-MM-dd");
}

/** Date du jour (heure locale) au format yyyy-mm-dd. */
export function todayIso(): string {
  return toIsoDate(new Date());
}

/** Vrai si la chaîne est une date ISO yyyy-mm-dd valide. */
export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    isValid(parseISO(value))
  );
}

/**
 * Date d'échéance = date d'émission + délai (jours calendaires).
 * Retourne null si la date est invalide ou le délai absent / négatif.
 */
export function computeDateEcheance(
  dateEmission: string | null | undefined,
  delaiJours: number | null | undefined,
): string | null {
  if (
    !dateEmission ||
    delaiJours == null ||
    !Number.isFinite(delaiJours) ||
    delaiJours < 0
  ) {
    return null;
  }
  const d = parseISO(dateEmission);
  if (!isValid(d)) return null;
  return format(addDays(d, Math.round(delaiJours)), "yyyy-MM-dd");
}

/** Vrai si le bon est encore ouvert (pas terminé, facturé ni annulé). */
export function isOpen(wo: Pick<WorkOrder, "status">): boolean {
  return !CLOSED_STATUSES.includes(wo.status);
}

/**
 * Nombre de jours de retard (0 si pas d'échéance, bon clos ou pas en retard).
 * Échéance le 10, aujourd'hui le 12 => 2 jours.
 */
export function daysLate(
  wo: Pick<WorkOrder, "status" | "dateEcheance">,
  today: DateInput = new Date(),
): number {
  if (!isOverdue(wo, today)) return 0;
  return differenceInCalendarDays(
    toDate(toIsoDate(today)),
    parseISO(wo.dateEcheance as string),
  );
}

/** En retard : échéance strictement avant aujourd'hui et statut ouvert. */
export function isOverdue(
  wo: Pick<WorkOrder, "status" | "dateEcheance">,
  today: DateInput = new Date(),
): boolean {
  if (!isOpen(wo) || !isIsoDate(wo.dateEcheance)) return false;
  return wo.dateEcheance < toIsoDate(today);
}

/** Nombre de jours avant l'échéance (négatif si dépassée, null si pas d'échéance). */
export function daysUntilDue(
  wo: Pick<WorkOrder, "dateEcheance">,
  today: DateInput = new Date(),
): number | null {
  if (!isIsoDate(wo.dateEcheance)) return null;
  return differenceInCalendarDays(
    parseISO(wo.dateEcheance),
    toDate(toIsoDate(today)),
  );
}
