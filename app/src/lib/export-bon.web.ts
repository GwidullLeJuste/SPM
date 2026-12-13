/** PDF d'un bon (web) : fichier d'origine dans la visionneuse, sinon aperçu de la fiche avec « Imprimer / PDF ». */
import { getEntreprise } from "@/services/entreprise";
import type { WorkOrder } from "@/types/models";

import { bonFileName, bonHtml } from "./bon-pdf";
import { openStoredFile } from "./open-file";
import { showPrint } from "./print-preview";

export async function exportBon(
  wo: WorkOrder,
  opts: { noms?: string[] } = {},
): Promise<void> {
  if (wo.sourceFilePath) {
    await openStoredFile(wo.sourceFilePath);
    return;
  }
  showPrint({
    html: bonHtml(wo, { ...opts, entreprise: await getEntreprise() }),
    title: bonFileName(wo),
  });
}
