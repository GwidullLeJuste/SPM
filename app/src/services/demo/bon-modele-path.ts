/** MODE DÉMO — chemin du document d'origine d'un bon (copie du modèle du bailleur, dessinée à l'ouverture). */
import { bonFileName } from "@/lib/bon-pdf";
import type { WorkOrder } from "@/types/models";

export const BON_MODELE_PREFIX = "demo-bons/";

export function bonModelePath(
  wo: Pick<WorkOrder, "id" | "numeroBon" | "residence">,
): string {
  return `${BON_MODELE_PREFIX}${wo.id}/${bonFileName(wo)}.svg`;
}
