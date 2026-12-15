/**
 * Lecture d'un bon sur téléphone (iOS / Android), sans IA ni serveur :
 * chaque page du PDF est convertie en image, puis le texte est reconnu sur l'appareil
 * (ML Kit, reconnaissance de caractères hors ligne). Une photo, ou les pages venant
 * du scanner du téléphone, sont lues directement en pleine taille.
 * Nécessite une version compilée de l'app (EAS / dev build), pas Expo Go.
 */
import TextRecognition from "@react-native-ml-kit/text-recognition";
import PdfThumbnail from "react-native-pdf-thumbnail";

import type { OcrLine, OcrResult } from "@/lib/bonParser/types";

import { MAX_PAGES, isPdf, type ReadInput } from "./types";

async function recognize(imageUri: string, page: number): Promise<OcrLine[]> {
  const res = await TextRecognition.recognize(imageUri);
  const out: OcrLine[] = [];
  for (const block of res.blocks) {
    for (const line of block.lines) {
      const f = line.frame;
      if (!f || !line.text.trim()) continue;
      out.push({
        text: line.text.trim(),
        x: f.left,
        y: f.top,
        w: f.width,
        h: f.height,
        page,
      });
    }
  }
  return out;
}

export async function readDocument(input: ReadInput): Promise<OcrResult> {
  const { onProgress } = input;
  const lines: OcrLine[] = [];
  const scans = (input.pageImages ?? []).slice(0, MAX_PAGES);
  if (scans.length) {
    for (let i = 0; i < scans.length; i++) {
      onProgress?.(
        scans.length > 1
          ? `Lecture de la page ${i + 1}/${scans.length}…`
          : "Lecture du document…",
      );
      lines.push(...(await recognize(scans[i], i + 1)));
    }
  } else if (isPdf(input)) {
    onProgress?.("Ouverture du PDF…");
    const pages = (await PdfThumbnail.generateAllPages(input.uri, 100)).slice(
      0,
      MAX_PAGES,
    );
    for (let i = 0; i < pages.length; i++) {
      onProgress?.(
        pages.length > 1
          ? `Lecture de la page ${i + 1}/${pages.length}…`
          : "Lecture du document…",
      );
      lines.push(...(await recognize(pages[i].uri, i + 1)));
    }
  } else {
    onProgress?.("Lecture de la photo…");
    lines.push(...(await recognize(input.uri, 1)));
  }
  return { lines, fullText: lines.map((l) => l.text).join("\n") };
}
