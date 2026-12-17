/**
 * Export PDF d'une attestation ou d'un devis (web) : aperçu dans l'application, puis « Imprimer / PDF ».
 * Le PDF officiel (rangé dans Drive) est fait par le serveur pour tout document validé.
 */
import type { Report } from "@/types/models";

import { attestationFileName, attestationHtml } from "./attestation-pdf";
import { devisFileName, devisHtml } from "./devis-pdf";
import { attestationAssets } from "./export-attestation-assets";
import { showPrint } from "./print-preview";
import { showToast } from "./toast";

export async function exportAttestation(
  r: Report,
  opts: { etabliPar?: string; sansPrix?: boolean } = {},
): Promise<void> {
  const assets = await attestationAssets(r);
  if (r.status !== "brouillon")
    showToast("Le PDF sera rangé dans Drive automatiquement");
  if (r.type === "devis") {
    showPrint({
      html: devisHtml(r, {
        ...opts,
        photos: assets.photos,
        entreprise: assets.entreprise,
      }),
      title: devisFileName(r),
    });
    return;
  }
  showPrint({
    html: attestationHtml(r, assets),
    title: attestationFileName(r),
  });
}
