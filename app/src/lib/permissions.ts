/**
 * Qui peut faire quoi (même logique que les règles Firestore) :
 *  - patron (admin) : tout ;
 *  - secrétaire : tout modifier (bons, devis, attestations, annuaire) ;
 *  - ouvrier : seulement ce qu'il a créé (ou les attestations où il est l'intervenant, ou
 *    les documents d'un bon sur lequel il est prévu : deux techniciens sur la même intervention),
 *    et les rendez-vous du calendrier (créer, déplacer, retirer — le bon reste).
 */
import type { Report, Role, WorkOrder } from "@/types/models";

export const isEditorRole = (role: Role | null | undefined) =>
  role === "admin" || role === "secretaire";

export function canEditReport(
  role: Role | null | undefined,
  uid: string | null | undefined,
  r: Pick<Report, "authorId" | "intervenant"> &
    Partial<Pick<Report, "workOrderId">>,
  /** Bon du document (lu par `workOrderId`) : le technicien prévu dessus peut le modifier */
  bon?: Pick<WorkOrder, "id" | "assignedTo"> | null,
): boolean {
  if (isEditorRole(role)) return true;
  if (role !== "ouvrier" || !uid) return false;
  if (r.authorId === uid || r.intervenant?.uid === uid) return true;
  return (
    !!bon &&
    !!r.workOrderId &&
    bon.id === r.workOrderId &&
    (bon.assignedTo ?? []).includes(uid)
  );
}

/**
 * Historique des versions : patron, secrétaires et le technicien qui a fait le document
 * (auteur ou intervenant). Partout ailleurs, seule la dernière version se voit.
 */
export function canSeeVersions(
  role: Role | null | undefined,
  uid: string | null | undefined,
  r: Pick<Report, "authorId" | "intervenant">,
): boolean {
  if (isEditorRole(role)) return true;
  if (role !== "ouvrier" || !uid) return false;
  return r.authorId === uid || r.intervenant?.uid === uid;
}

/** Modifier le contenu d'un bon (hors rendez-vous). */
export function canEditWorkOrder(
  role: Role | null | undefined,
  uid: string | null | undefined,
  wo: Pick<WorkOrder, "createdBy">,
): boolean {
  if (isEditorRole(role)) return true;
  return role === "ouvrier" && !!uid && wo.createdBy === uid;
}

/** Prix (lignes, totaux, BPU, PDF du devis) : patron et secrétaires ; jamais les techniciens. */
export const canSeePrices = (role: Role | null | undefined) =>
  isEditorRole(role);
