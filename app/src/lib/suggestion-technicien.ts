/**
 * Technicien proposé quand on planifie un bon sans personne assignée : celui qui est passé
 * le plus récemment à la même résidence (ou à la même adresse), sinon dans la même ville.
 * C'est une simple proposition : la secrétaire peut la changer.
 */
import { normalizeVille } from "@/lib/overdue";
import type { WorkOrder } from "@/types/models";

type BonLieu = Pick<WorkOrder, "id" | "residence" | "adresse">;
type BonPasse = BonLieu & Pick<WorkOrder, "assignedTo" | "rdv">;

export type SuggestionTechnicien = {
  uid: string;
  /** Même résidence ou même adresse, sinon même ville */
  raison: "residence" | "ville";
  /** Début du dernier passage (ms) */
  date: number;
};

/** Rue sans le bâtiment ni l'appartement (« 12 av. X, Bât B » → « 12 av x »). */
const rueDe = (b: BonLieu) =>
  normalizeVille((b.adresse?.rue ?? "").split(",")[0]);

function memeLieu(a: BonLieu, b: BonLieu): boolean {
  const resA = normalizeVille(a.residence);
  if (resA && resA === normalizeVille(b.residence)) return true;
  const rueA = rueDe(a);
  return (
    !!rueA &&
    rueA === rueDe(b) &&
    normalizeVille(a.adresse?.ville) === normalizeVille(b.adresse?.ville)
  );
}

function memeVille(a: BonLieu, b: BonLieu): boolean {
  const v = normalizeVille(a.adresse?.ville);
  return !!v && v === normalizeVille(b.adresse?.ville);
}

/**
 * Technicien suggéré pour `bon`, d'après les passages déjà faits (rendez-vous commencés
 * avant `maintenant`). `possibles` : personnes qu'on peut assigner (les autres sont ignorées).
 */
export function suggererTechnicien(
  bon: BonLieu,
  bons: readonly BonPasse[],
  possibles: readonly string[],
  maintenant: number = Date.now(),
): SuggestionTechnicien | null {
  const ok = new Set(possibles);
  const passages = bons
    .filter((b) => b.id !== bon.id && b.rdv && b.rdv.start <= maintenant)
    .map((b) => ({ b, uid: b.assignedTo.find((u) => ok.has(u)) }))
    .filter((x): x is { b: BonPasse; uid: string } => !!x.uid)
    .sort((x, y) => y.b.rdv!.start - x.b.rdv!.start);
  const lieu = passages.find((x) => memeLieu(bon, x.b));
  if (lieu)
    return { uid: lieu.uid, raison: "residence", date: lieu.b.rdv!.start };
  const ville = passages.find((x) => memeVille(bon, x.b));
  if (ville)
    return { uid: ville.uid, raison: "ville", date: ville.b.rdv!.start };
  return null;
}
