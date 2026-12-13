/**
 * Export PDF d'une attestation (téléphone) : PDF créé sur l'appareil, rangé avec
 * l'attestation (pdfPath), puis feuille de partage (Mail, Messages, Fichiers…).
 */
import { A4_POINTS } from "@/lib/pdf-page";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

import { updateReport } from "@/services/reports";
import { envoyerFichierPlusTard } from "@/services/uploads";
import type { Report } from "@/types/models";

import { attestationFileName, attestationHtml } from "./attestation-pdf";
import { devisFileName, devisHtml } from "./devis-pdf";
import { attestationAssets } from "./export-attestation-assets";

export async function exportAttestation(
  r: Report,
  opts: { etabliPar?: string; sansPrix?: boolean } = {},
): Promise<void> {
  const assets = await attestationAssets(r, true);
  const devis = r.type === "devis";
  const name = devis ? devisFileName(r) : attestationFileName(r);
  const html = devis
    ? devisHtml(r, {
        ...opts,
        photos: assets.photos,
        entreprise: assets.entreprise,
      })
    : attestationHtml(r, assets);
  const { uri } = await Print.printToFileAsync({ html, ...A4_POINTS });
  const file = new File(Paths.cache, `${name}.pdf`);
  if (file.exists) file.delete();
  new File(uri).move(file);
  const path = `reports/${r.id}/${name}.pdf`;
  // Le devis sans prix (technicien) n'est que partagé : le PDF officiel reste celui avec les prix
  if (!(devis && opts.sansPrix))
    try {
      await envoyerFichierPlusTard(file.uri, path, "application/pdf");
      await updateReport(r.id, { pdfPath: path });
    } catch {
      // hors ligne : le partage reste possible
    }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: name,
    });
  }
}
