/**
 * Export du décompte des heures (téléphone) : fichier Excel (modèle rempli) ou PDF, puis
 * feuille de partage (Mail, WhatsApp, Fichiers…).
 */
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

import {
  type DonneesDecompte,
  fichierDecompte,
  nomFichierDecompte,
} from "@/lib/heures-excel";
import { heuresFileName, heuresHtml } from "@/lib/heures-pdf";
import { A4_POINTS } from "@/lib/pdf-page";

export const MIME_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function exporterExcelHeures(
  d: DonneesDecompte,
  annee: number,
  mois: number,
): Promise<void> {
  const nom = nomFichierDecompte(d.nom, annee, mois);
  const f = new File(Paths.cache, nom);
  if (f.exists) f.delete();
  await f.write(fichierDecompte(d, annee, mois));
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(f.uri, {
      mimeType: MIME_XLSX,
      UTI: "org.openxmlformats.spreadsheetml.sheet",
      dialogTitle: nom,
    });
}

export async function exporterPdfHeures(
  d: DonneesDecompte,
  annee: number,
  mois: number,
): Promise<void> {
  const nom = heuresFileName(d.nom, annee, mois);
  const { uri } = await Print.printToFileAsync({
    html: heuresHtml(annee, mois, d),
    ...A4_POINTS,
  });
  const f = new File(Paths.cache, `${nom}.pdf`);
  if (f.exists) f.delete();
  new File(uri).move(f);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(f.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: nom,
    });
}
