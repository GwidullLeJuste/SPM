/**
 * Heures du connecteur Claude : tout est dit et lu à l'heure de Nice (Europe/Paris).
 * Les rendez-vous sont stockés en millisecondes (CalendarSlot).
 */
const ZONE = "Europe/Paris";

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function champs(ms: number) {
  const p = parts.formatToParts(ms);
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return { y: v("year"), m: v("month"), d: v("day"), h: v("hour"), mi: v("minute"), s: v("second") };
}

/** Décalage (ms) de l'heure de Paris par rapport à UTC à cet instant. */
function decalage(ms: number): number {
  const c = champs(ms);
  return Date.UTC(c.y, c.m - 1, c.d, c.h, c.mi, c.s) - Math.floor(ms / 1000) * 1000;
}

const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HEURE = /^(\d{1,2})[:hH](\d{2})?$/;

/** « 2026-12-16 » + « 10:00 » (ou « 10h », « 9h30 ») à l'heure de Paris -> ms. null si invalide. */
export function parisVersMs(date: string, heure: string): number | null {
  const d = RE_DATE.exec(date.trim());
  const h = RE_HEURE.exec(heure.trim());
  if (!d || !h) return null;
  const [y, m, j] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm] = [Number(h[1]), Number(h[2] ?? 0)];
  if (m < 1 || m > 12 || j < 1 || j > 31 || hh > 23 || mm > 59) return null;
  const naif = Date.UTC(y, m - 1, j, hh, mm);
  let ms = naif - decalage(naif);
  ms = naif - decalage(ms);
  const c = champs(ms);
  if (c.y !== y || c.m !== m || c.d !== j) return null; // 31 février…
  return ms;
}

/** Début du jour (00:00, heure de Paris) de cette date ISO. */
export function debutJour(date: string): number | null {
  return parisVersMs(date, "00:00");
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** ms -> « 2026-12-16 » (jour à Paris) */
export function jourIso(ms: number): string {
  const c = champs(ms);
  return `${c.y}-${p2(c.m)}-${p2(c.d)}`;
}

/** ms -> « 10:00 » (heure de Paris) */
export function heure(ms: number): string {
  const c = champs(ms);
  return `${p2(c.h)}:${p2(c.mi)}`;
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** ms -> « mardi 16/12/2026 » */
export function jourLisible(ms: number): string {
  const c = champs(ms);
  const js = new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay();
  return `${JOURS[js]} ${p2(c.d)}/${p2(c.m)}/${c.y}`;
}

/** Créneau lisible : « mardi 16/12/2026 de 10:00 à 11:00 » */
export function creneauLisible(slot: { start: number; end: number }): string {
  return `${jourLisible(slot.start)} de ${heure(slot.start)} à ${heure(slot.end)}`;
}

/** N° d'urgence comme l'appli : « URG-20261212-143000 » (heure de Paris). */
export function numeroUrgence(ms: number): string {
  const c = champs(ms);
  return `URG-${c.y}${p2(c.m)}${p2(c.d)}-${p2(c.h)}${p2(c.mi)}${p2(c.s)}`;
}

/** Ajoute n jours à une date ISO. */
export function plusJours(date: string, n: number): string {
  const d = RE_DATE.exec(date);
  if (!d) return date;
  const t = new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]) + n));
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`;
}
