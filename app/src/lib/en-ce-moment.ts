/**
 * Intervention d'un technicien « en ce moment », d'après le planning : le bon marqué en cours
 * aujourd'hui, sinon le rendez-vous dont le créneau contient l'heure actuelle ; à défaut, sa
 * prochaine intervention de la journée.
 */
import type { WorkOrder } from "@/types/models";

const FINI: WorkOrder["status"][] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
  "annule",
];

function memeJour(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
}

export type EnCeMoment = {
  actuel: WorkOrder | null;
  prochain: WorkOrder | null;
};

export function enCeMoment(
  bons: readonly WorkOrder[],
  uid: string,
  now: number,
): EnCeMoment {
  const duJour = bons
    .filter(
      (w) =>
        w.rdv &&
        w.assignedTo.includes(uid) &&
        !FINI.includes(w.status) &&
        memeJour(w.rdv.start, now),
    )
    .sort((a, b) => a.rdv!.start - b.rdv!.start);
  const actuel =
    duJour.find((w) => w.status === "en_cours") ??
    duJour.find((w) => w.rdv!.start <= now && now < w.rdv!.end) ??
    null;
  const prochain =
    duJour.find((w) => w !== actuel && w.rdv!.start > now) ?? null;
  return { actuel, prochain };
}
