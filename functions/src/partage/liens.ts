// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Liens entre un bon de travaux et ses attestations / devis :
 * même bon (workOrderId), ou même n° de bon (document créé depuis l'annuaire).
 */
import type { Report, WorkOrder } from "./models";

/** N° de bon comparable : sans « BT », espaces, tirets ni casse. */
export function cleBon(n: string | null | undefined): string {
  return (n ?? "")
    .trim()
    .replace(/^bt\b/i, "")
    .replace(/[\s\-_/.]+/g, "")
    .toLowerCase();
}

/** Attestations et devis du bon, les plus récents d'abord. */
export function documentsDuBon(
  wo: Pick<WorkOrder, "id" | "numeroBon">,
  reports: Report[],
): Report[] {
  const cle = cleBon(wo.numeroBon);
  return reports
    .filter(
      (r) => r.workOrderId === wo.id || (!!cle && cleBon(r.numeroBon) === cle),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Le bon d'un document (par son id, sinon par le n° de bon). */
export function bonDuDocument(
  r: Pick<Report, "workOrderId" | "numeroBon">,
  bons: WorkOrder[],
): WorkOrder | null {
  if (r.workOrderId) {
    const w = bons.find((b) => b.id === r.workOrderId);
    if (w) return w;
  }
  const cle = cleBon(r.numeroBon);
  return cle ? (bons.find((b) => cleBon(b.numeroBon) === cle) ?? null) : null;
}

/** Les autres documents liés au même bon (sans le document lui-même). */
export function documentsAssocies(
  r: Report,
  bon: WorkOrder | null,
  reports: Report[],
): Report[] {
  const cles = [cleBon(r.numeroBon), cleBon(bon?.numeroBon)].filter(Boolean);
  return reports
    .filter((x) => x.id !== r.id)
    .filter(
      (x) =>
        (bon && x.workOrderId === bon.id) ||
        (!!r.workOrderId && x.workOrderId === r.workOrderId) ||
        cles.includes(cleBon(x.numeroBon)),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
