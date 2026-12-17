/**
 * Export PDF d'une attestation ou d'un devis (téléphone) : PDF créé sur l'appareil (même
 * hors ligne) seulement pour le partager tout de suite (Mail, Messages, Fichiers…).
 * Le PDF officiel (pdfPath, copie Drive) est fait par le serveur dès que le document est
 * validé, et refait quand son contenu change (functions/src/pdf).
 */
import { A4_POINTS } from "@/lib/pdf-page";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";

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
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: name,
    });
  }
}
