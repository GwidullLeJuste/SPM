/**
 * Lecteur de bons de travaux, 100 % local et sans IA : texte (PDF ou OCR) → champs du bon.
 * Détecte le bailleur puis applique ses règles de mise en page ; sinon lecture générique.
 */
import type { ExtractedFields } from "@/types/models";

import { parseBatigere } from "./batigere";
import { parseCdc } from "./cdc";
import { parseErilia } from "./erilia";
import { parseGeneric } from "./generic";
import { Doc } from "./layout";
import type { OcrResult } from "./types";

export type { OcrLine, OcrResult } from "./types";
export { ocrFromText } from "./layout";

/** Bailleur reconnu d'après le texte (et le nom du fichier). */
export function detectBailleur(n: string, fileName = ""): string | undefined {
  const f = fileName.toUpperCase();
  if (/ERILIA/.test(n)) return "Erilia";
  if (/BATIGERE/.test(n) || /^DT[\s_-]/.test(f)) return "Batigère";
  if (/CDC\s*HABITAT|\bCDC\b|BON DE COMMANDE[\s\S]{0,30}F\d{2}\s?\//.test(n))
    return "CDC Habitat";
  if (/COTE D.?AZUR HABITAT|\bCAH\b/.test(n)) return "Côte d'Azur Habitat";
  if (/METROPOLE NICE|NICE COTE D.?AZUR|VILLE DE NICE|ALLOB|NOVAZUR/.test(n))
    return "Métropole Nice";
  if (/^BT[\s_-]/.test(f)) return "Erilia";
  return undefined;
}

/** Nombre de champs importants trouvés, pour l'indice de confiance. */
const KEYS: (keyof ExtractedFields)[] = [
  "numeroBon",
  "adresse",
  "objet",
  "dateEmission",
  "residence",
];

export function parseBon(ocr: OcrResult, fileName?: string): ExtractedFields {
  const doc = new Doc(ocr);
  const bailleur = detectBailleur(doc.n, fileName);
  const draft =
    bailleur === "Erilia"
      ? parseErilia(doc, fileName)
      : bailleur === "Batigère"
        ? parseBatigere(doc, fileName)
        : bailleur === "CDC Habitat"
          ? parseCdc(doc)
          : parseGeneric(doc, bailleur, fileName);
  if (!bailleur) draft.warnings.push("Bailleur non reconnu");
  const found = KEYS.filter((k) => {
    const v = draft[k];
    return k === "adresse" ? Boolean(draft.adresse?.ville) : Boolean(v);
  }).length;
  // Objet tout en majuscules → phrase normale
  if (draft.objet) {
    const letters = draft.objet.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (
      letters.length > 6 &&
      letters.replace(/[^A-ZÀ-Ý]/g, "").length / letters.length > 0.8
    ) {
      const lower = draft.objet.toLowerCase();
      draft.objet = lower.charAt(0).toUpperCase() + lower.slice(1);
    }
  }
  const { warnings, ...fields } = draft;
  return {
    ...fields,
    confidence: Math.round((found / KEYS.length) * 100) / 100,
    warnings,
  };
}
