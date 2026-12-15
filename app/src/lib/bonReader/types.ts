/** Lecture du texte d'un bon (PDF ou photo), 100 % sur l'appareil. */
import type { OcrResult } from "@/lib/bonParser/types";

export interface ReadInput {
  /** URI locale (file://, content://, blob:, data:) */
  uri: string;
  mimeType?: string | null;
  name?: string | null;
  /**
   * Pages scannées en pleine taille (scanner du téléphone). Lues à la place du PDF :
   * le PDF rendu en image fait 595 px de large, trop petit pour un texte net.
   */
  pageImages?: string[];
  /** Message d'avancement en français (« Lecture de la page 1/2… ») */
  onProgress?: (message: string) => void;
}

export type ReadDocument = (input: ReadInput) => Promise<OcrResult>;

export function isPdf(input: ReadInput): boolean {
  return (
    (input.mimeType ?? "").includes("pdf") ||
    /\.pdf$/i.test(input.name ?? "") ||
    /\.pdf$/i.test(input.uri)
  );
}

/** Nombre maximum de pages lues (les bons tiennent sur 1 à 2 pages). */
export const MAX_PAGES = 3;
