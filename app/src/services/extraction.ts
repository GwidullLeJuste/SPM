/**
 * Lecture automatique d'un bon (PDF ou photo) pour pré-remplir la saisie.
 * 100 % sur l'appareil, sans IA : texte du PDF ou reconnaissance de caractères,
 * puis règles de mise en page par bailleur (lib/bonParser). Le fichier est aussi
 * envoyé dans uploads/{uid}/… pour être rattaché au bon à l'enregistrement.
 */
import { parseBon } from "@/lib/bonParser";
import { enLigne } from "@/lib/hors-ligne/reseau";
import { readDocument } from "@/lib/bonReader/read";
import type { ExtractedFields } from "@/types/models";

import { guessContentType, safeFileName, uploadLocalFile } from "./uploads";
import { requireUid } from "./workOrders";

export interface ExtractFileInput {
  localUri: string;
  mimeType?: string | null;
  fileName?: string | null;
  kind: "bon" | "devis";
  /** Pages du scanner du téléphone, en pleine taille (lues à la place du PDF). */
  pageImages?: string[];
  onProgress?: (message: string) => void;
}

export interface ExtractFileResult {
  fields: ExtractedFields;
  /** Chemin Storage du fichier envoyé (uploads/{uid}/...), à réutiliser avec moveUploadToSource */
  uploadPath: string;
}

/** Joint un fichier sans le lire (photo ou capture d'un message pour une urgence). */
export async function attachFile({
  localUri,
  mimeType,
  fileName,
}: Omit<
  ExtractFileInput,
  "kind" | "onProgress" | "pageImages"
>): Promise<string> {
  const uid = requireUid();
  const name = safeFileName(
    fileName || localUri.split("/").pop() || "piece-jointe",
  );
  const uploadPath = `uploads/${uid}/${Date.now()}-${name}`;
  // Sans réseau : pas de copie provisoire, le fichier du téléphone sera joint au bon
  // (et envoyé au retour du réseau, voir moveUploadToSource)
  if (enLigne())
    await uploadLocalFile(
      localUri,
      uploadPath,
      mimeType || guessContentType(name),
    );
  return uploadPath;
}

/**
 * Urgence : joint la capture du mail ou du SMS (ou une photo, un PDF) et en lit le texte,
 * sur l'appareil. Texte vide si la lecture échoue : le fichier reste joint.
 */
export async function attachAndRead({
  localUri,
  mimeType,
  fileName,
  pageImages,
  onProgress,
}: Omit<ExtractFileInput, "kind">): Promise<{
  uploadPath: string;
  texte: string;
}> {
  const name = safeFileName(
    fileName || localUri.split("/").pop() || "piece-jointe",
  );
  const type = mimeType || guessContentType(name);
  const upload = attachFile({ localUri, mimeType: type, fileName: name });
  let texte = "";
  try {
    const ocr = await readDocument({
      uri: localUri,
      mimeType: type,
      name,
      pageImages,
      onProgress,
    });
    texte = ocr.fullText;
  } catch {
    texte = "";
  }
  return { uploadPath: await upload, texte };
}

/**
 * Lit le document et l'envoie en parallèle. Si la lecture échoue, les champs sont vides
 * (avec un avertissement) mais le fichier reste joint.
 */
export async function extractFromFile({
  localUri,
  mimeType,
  fileName,
  pageImages,
  onProgress,
}: ExtractFileInput): Promise<ExtractFileResult> {
  const uid = requireUid();
  const name = safeFileName(
    fileName || localUri.split("/").pop() || "document",
  );
  const type = mimeType || guessContentType(name);
  const uploadPath = `uploads/${uid}/${Date.now()}-${name}`;

  // Sans réseau : pas de copie provisoire (voir attachFile)
  const upload = enLigne()
    ? uploadLocalFile(localUri, uploadPath, type)
    : Promise.resolve(uploadPath);
  let fields: ExtractedFields;
  try {
    const ocr = await readDocument({
      uri: localUri,
      mimeType: type,
      name: fileName ?? name,
      pageImages,
      onProgress,
    });
    fields = parseBon(ocr, fileName ?? name);
  } catch {
    fields = {
      confidence: 0,
      warnings: [
        "Le document n'a pas pu être lu automatiquement : complétez les champs à la main.",
      ],
    };
  }
  await upload;
  return { fields, uploadPath };
}
