/**
 * PDF d'un bon (téléphone) : le fichier d'origine s'il existe, sinon une fiche PDF
 * créée sur l'appareil ; puis feuille de partage (Mail, WhatsApp, Messages, Fichiers…).
 */
import { A4_POINTS } from "@/lib/pdf-page";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

import { getEntreprise } from "@/services/entreprise";
import { getDownloadUrl } from "@/services/uploads";
import type { WorkOrder } from "@/types/models";

import { bonFileName, bonHtml } from "./bon-pdf";

export async function exportBon(
  wo: WorkOrder,
  opts: { noms?: string[] } = {},
): Promise<void> {
  const name = bonFileName(wo);
  let file: File;
  if (wo.sourceFilePath) {
    const ext =
      wo.sourceFilePath.split("?")[0].split(".").pop()?.toLowerCase() || "pdf";
    file = new File(Paths.cache, `${name}.${ext}`);
    if (file.exists) file.delete();
    file = await File.downloadFileAsync(
      await getDownloadUrl(wo.sourceFilePath),
      file,
    );
  } else {
    const { uri } = await Print.printToFileAsync({
      html: bonHtml(wo, { ...opts, entreprise: await getEntreprise() }),
      ...A4_POINTS,
    });
    file = new File(Paths.cache, `${name}.pdf`);
    if (file.exists) file.delete();
    new File(uri).move(file);
  }
  if (await Sharing.isAvailableAsync()) {
    const pdf = file.uri.toLowerCase().endsWith(".pdf");
    await Sharing.shareAsync(
      file.uri,
      pdf
        ? {
            mimeType: "application/pdf",
            UTI: "com.adobe.pdf",
            dialogTitle: name,
          }
        : { dialogTitle: name },
    );
  }
}
