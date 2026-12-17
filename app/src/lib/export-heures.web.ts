/** Export du décompte des heures (web) : l'Excel se télécharge, le PDF s'ouvre en aperçu. */
// Le modèle Excel (gros) n'est chargé qu'à l'export : import(…) plus bas
import type { DonneesDecompte } from "@/lib/heures-excel";
import { heuresFileName, heuresHtml } from "@/lib/heures-pdf";

import { showPrint } from "./print-preview";

export const MIME_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function exporterExcelHeures(
  d: DonneesDecompte,
  annee: number,
  mois: number,
): Promise<void> {
  const { fichierDecompte, nomFichierDecompte } = await import(
    "@/lib/heures-excel"
  );
  const octets = fichierDecompte(d, annee, mois);
  const url = URL.createObjectURL(
    new Blob([octets as BlobPart], { type: MIME_XLSX }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichierDecompte(d.nom, annee, mois);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function exporterPdfHeures(
  d: DonneesDecompte,
  annee: number,
  mois: number,
): Promise<void> {
  showPrint({
    html: heuresHtml(annee, mois, d),
    title: heuresFileName(d.nom, annee, mois),
  });
}
