// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Absences (congés, maladie) : qui est absent quand, et à qui passent ses rendez-vous.
 * Une absence couvre des journées entières, du jour `du` au jour `au` inclus.
 */
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";

import { toDate, toIsoDate } from "./dates";
import type { Absence, AbsenceMotif, CalendarSlot } from "./models";

export const MOTIF_LABELS: Record<AbsenceMotif, string> = {
  conges: "Congés",
  maladie: "Maladie",
};

/** « Congés », « Maladie », ou « Absence » quand le motif n'est pas visible (collègue) */
export function libelleAbsence(a: Pick<Absence, "motif">): string {
  return a.motif ? MOTIF_LABELS[a.motif] : "Absence";
}

/** [début du premier jour, début du lendemain du dernier jour[ en ms (heure locale). */
export function plageAbsence(a: Pick<Absence, "du" | "au">): [number, number] {
  const debut = toDate(a.du);
  debut.setHours(0, 0, 0, 0);
  const fin = addDays(toDate(a.au), 1);
  fin.setHours(0, 0, 0, 0);
  return [debut.getTime(), fin.getTime()];
}

/** L'absence couvre-t-elle ce jour (yyyy-mm-dd) ? */
function absentLe(a: Pick<Absence, "du" | "au">, iso: string): boolean {
  return a.du <= iso && iso <= a.au;
}

/** Absences en cours ce jour-là. */
export function absencesDuJour(absences: Absence[], iso: string): Absence[] {
  return absences.filter((a) => absentLe(a, iso));
}

/** Absence de `uid` qui touche le créneau, ou null. */
export function absenceSur(
  absences: Absence[],
  uid: string,
  slot: CalendarSlot | null,
): Absence | null {
  if (!slot) return null;
  const premier = toIsoDate(slot.start);
  const dernier = toIsoDate(Math.max(slot.start, slot.end - 1));
  return (
    absences.find((a) => a.uid === uid && a.du <= dernier && premier <= a.au) ??
    null
  );
}

/** Personnes choisies absentes sur le créneau, avec leur absence. */
export function absentsSur(
  absences: Absence[],
  uids: string[],
  slot: CalendarSlot | null,
): { uid: string; absence: Absence }[] {
  return uids.flatMap((uid) => {
    const absence = absenceSur(absences, uid, slot);
    return absence ? [{ uid, absence }] : [];
  });
}

/** Les rendez-vous de l'absent passent au remplaçant (sans doublon) ; sans remplaçant, il est retiré. */
export function remplacerAssignes(
  assignedTo: string[],
  absent: string,
  remplacant: string | null,
): string[] {
  const out: string[] = [];
  for (const u of assignedTo) {
    const v = u === absent ? remplacant : u;
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** « du 22/12 au 02/01 », ou « le 22/12 » pour un seul jour. */
export function periodeAbsence(a: Pick<Absence, "du" | "au">): string {
  const j = (iso: string) => format(toDate(iso), "dd/MM");
  return a.du === a.au ? `le ${j(a.du)}` : `du ${j(a.du)} au ${j(a.au)}`;
}

/** Nombre de jours (calendaires) couverts. */
export function joursAbsence(a: Pick<Absence, "du" | "au">): number {
  const [d, f] = plageAbsence(a);
  return Math.round((f - d) / 86_400_000);
}

/** Les absences qui se chevauchent pour une même personne (hors `sauf`). */
export function chevauchement(
  absences: Absence[],
  a: Pick<Absence, "uid" | "du" | "au">,
  sauf?: string,
): Absence | null {
  return (
    absences.find(
      (x) =>
        x.id !== sauf && x.uid === a.uid && x.du <= a.au && a.du <= x.au,
    ) ?? null
  );
}
