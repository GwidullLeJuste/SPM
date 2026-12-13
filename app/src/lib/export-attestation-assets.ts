/** Photos et cachet d'une attestation, pour le PDF (data URI si `inline`). */
import type { Entreprise } from "@/constants/entreprise";
import { getCachetUrl } from "@/services/cachet";
import { getEntreprise } from "@/services/entreprise";
import { getDownloadUrl } from "@/services/uploads";
import type { Report } from "@/types/models";

import type { PdfPhoto } from "./attestation-pdf";

/** Image distante → data URI (le PDF est créé hors ligne). */
export async function asDataUri(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((ok, ko) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result));
    reader.onerror = () => ko(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function attestationAssets(
  r: Report,
  inline = false,
): Promise<{
  photos: PdfPhoto[];
  cachet: string | null;
  entreprise: Entreprise;
}> {
  const load = async (url: string) => (inline ? asDataUri(url) : url);
  const photos = (
    await Promise.all(
      (r.photos ?? []).map(async (p) => {
        try {
          return {
            kind: p.kind,
            src: await load(await getDownloadUrl(p.path)),
            ...(p.legende ? { legende: p.legende } : {}),
          };
        } catch {
          return null;
        }
      }),
    )
  ).filter((p): p is PdfPhoto => !!p);
  const cachetUrl = await getCachetUrl();
  const cachet = cachetUrl ? await load(cachetUrl).catch(() => null) : null;
  return { photos, cachet, entreprise: await getEntreprise() };
}
