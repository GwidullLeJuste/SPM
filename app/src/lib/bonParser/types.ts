/**
 * Types partagés du lecteur de bons (pur TypeScript, sans React Native).
 */

/** Une ligne de texte reconnue par l'OCR, avec sa boîte englobante (pixels de la page). */
export interface OcrLine {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Numéro de page, à partir de 1 */
  page: number;
}

/** Résultat d'OCR normalisé : lignes triées page par page, de haut en bas puis de gauche à droite. */
export interface OcrResult {
  lines: OcrLine[];
  fullText: string;
}

export type BonKind = 'bon' | 'devis';
