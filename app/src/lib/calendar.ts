/**
 * Calendrier : grille du mois, semaine, créneaux — logique pure (testée dans calendar.test.ts).
 * Semaines du lundi au dimanche, dates métier en ISO local yyyy-mm-dd.
 */
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";
import { format } from "date-fns/format";
import { startOfMonth } from "date-fns/startOfMonth";
import { startOfWeek } from "date-fns/startOfWeek";
import { fr } from "date-fns/locale/fr";

import type { CalendarSlot } from "@/types/models";

import { type DateInput, toDate, toIsoDate } from "./dates";

export const WEEKDAYS_SHORT = ["L", "M", "M", "J", "V", "S", "D"] as const;
export const WEEKDAYS = [
  "lun.",
  "mar.",
  "mer.",
  "jeu.",
  "ven.",
  "sam.",
  "dim.",
] as const;

interface MonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

/** Lundi de la semaine contenant `date` (yyyy-mm-dd). */
function weekStart(date: DateInput): string {
  return toIsoDate(startOfWeek(toDate(date), { weekStartsOn: 1 }));
}

/** Les 7 jours (lundi → dimanche) de la semaine contenant `date`. */
export function weekDays(date: DateInput): string[] {
  const start = toDate(weekStart(date));
  return Array.from({ length: 7 }, (_, i) => toIsoDate(addDays(start, i)));
}

/** Grille du mois : semaines complètes de 7 cases (lundi en premier). */
export function monthGrid(date: DateInput): MonthCell[][] {
  const first = startOfMonth(toDate(date));
  const month = first.getMonth();
  let cursor = startOfWeek(first, { weekStartsOn: 1 });
  const weeks: MonthCell[][] = [];
  do {
    const week: MonthCell[] = [];
    for (let i = 0; i < 7; i++) {
      week.push({
        iso: toIsoDate(cursor),
        day: cursor.getDate(),
        inMonth: cursor.getMonth() === month,
      });
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  } while (cursor.getMonth() === month);
  return weeks;
}

/** Décale d'un nombre de mois / semaines / jours. */
export function shift(
  date: DateInput,
  view: "mois" | "semaine" | "jour",
  step: number,
): string {
  const d = toDate(date);
  if (view === "mois") return toIsoDate(addMonths(startOfMonth(d), step));
  return toIsoDate(addDays(d, view === "semaine" ? 7 * step : step));
}

/** [début, fin[ en epoch ms couvrant la vue (grille du mois entière pour « mois »). */
export function rangeFor(
  date: DateInput,
  view: "mois" | "semaine" | "jour",
): [number, number] {
  if (view === "jour") {
    const s = toDate(toIsoDate(date)).getTime();
    return [s, toDate(toIsoDate(addDays(toDate(s), 1))).getTime()];
  }
  if (view === "semaine") {
    const s = toDate(weekStart(date));
    return [s.getTime(), addDays(s, 7).getTime()];
  }
  const grid = monthGrid(date);
  const s = toDate(grid[0][0].iso);
  return [
    s.getTime(),
    addDays(toDate(grid[grid.length - 1][6].iso), 1).getTime(),
  ];
}

/** « décembre 2026 » */
export function monthTitle(date: DateInput): string {
  return format(toDate(date), "MMMM yyyy", { locale: fr });
}

/** « 7 – 13 déc. 2026 » */
export function weekTitle(date: DateInput): string {
  const days = weekDays(date);
  const a = toDate(days[0]);
  const b = toDate(days[6]);
  const sameMonth = a.getMonth() === b.getMonth();
  return `${format(a, sameMonth ? "d" : "d MMM", { locale: fr })} – ${format(b, "d MMM yyyy", { locale: fr })}`;
}

/** Heures proposées pour un rendez-vous : 07:00 → 18:00 toutes les 30 min. */
export const TIME_OPTIONS: readonly string[] = Array.from(
  { length: 23 },
  (_, i) => {
    const minutes = 7 * 60 + i * 30;
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 === 0 ? "00" : "30"}`;
  },
);

/** Durées proposées (minutes). */
export const DURATION_OPTIONS = [
  { value: "30", label: "30 min" },
  { value: "60", label: "1 h" },
  { value: "120", label: "2 h" },
  { value: "240", label: "½ journée" },
] as const;

/** Créneau à partir d'une date yyyy-mm-dd, d'une heure « HH:mm » et d'une durée en minutes. */
export function makeSlot(
  dateIso: string,
  time: string,
  durationMin: number,
): CalendarSlot {
  const [h, m] = time.split(":").map(Number);
  const start = toDate(dateIso);
  start.setHours(h, m, 0, 0);
  return {
    start: start.getTime(),
    end: start.getTime() + durationMin * 60_000,
  };
}

/** « 12/12/2026 » ou « 12/12 » → yyyy-mm-dd (null si invalide). */
export function parseDateFr(
  text: string,
  reference: DateInput = new Date(),
): string | null {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = m[3] ? Number(m[3]) : toDate(reference).getFullYear();
  if (year < 100) year += 2000;
  const d = new Date(year, month - 1, day);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  )
    return null;
  return toIsoDate(d);
}
