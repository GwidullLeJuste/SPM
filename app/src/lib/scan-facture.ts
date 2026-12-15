/**
 * Scanner une facture comme un vrai scanner (téléphone) : bords détectés et recadrés
 * (VisionKit sur iPhone, ML Kit sur Android), pages assemblées en un PDF.
 */
import * as Print from "expo-print";
import DocumentScanner from "react-native-document-scanner-plugin";

import { asDataUri } from "./export-attestation-assets";
import type { JpegPage } from "./pdf-images";

export type ScanResult = {
  uri: string;
  mimeType: string;
  name: string;
  firstPage: string;
  /** Pages déjà scannées (appli web seulement). */
  pages?: JpegPage[];
  /** Images des pages en pleine taille (téléphone) : lues directement, pas le PDF réduit. */
  pageImages?: string[];
};

export const canScan = true;
/** « Scanner une facture » ouvre directement le scanner. */
export const scanAuto = true;
/** Le scanner du téléphone gère lui-même plusieurs pages. */
export const ajoutPage = false;

export async function scanFacture(
  _ajouterA?: ScanResult | null,
  prefixe = "facture",
): Promise<ScanResult | null> {
  const { scannedImages, status } = await DocumentScanner.scanDocument({
    croppedImageQuality: 70,
  });
  if (status === "cancel" || !scannedImages?.length) return null;
  const images = scannedImages.map((u) =>
    u.startsWith("file:") || u.startsWith("content:") ? u : `file://${u}`,
  );
  const pages = await Promise.all(images.map((u) => asDataUri(u)));
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:100%;height:100vh;object-fit:contain;page-break-after:always}img:last-child{page-break-after:auto}</style></head><body>${pages
    .map((p) => `<img src="${p}">`)
    .join("")}</body></html>`;
  const { uri } = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
  });
  return {
    uri,
    mimeType: "application/pdf",
    name: `${prefixe}-${Date.now()}.pdf`,
    firstPage: images[0],
    pageImages: images,
  };
}
