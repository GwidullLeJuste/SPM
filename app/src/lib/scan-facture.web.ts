/**
 * Scanner dans l'appli web : l'appareil photo du téléphone (ou un fichier image sur
 * ordinateur) prend la page, l'image est redressée en « mode scan » (papier blanc,
 * encre noire) et les pages sont assemblées en un PDF A4.
 */
import { ameliorerScan, type JpegPage, pdfFromJpegs } from "./pdf-images";

export type ScanResult = {
  uri: string;
  mimeType: string;
  name: string;
  firstPage: string;
  /** Pages déjà scannées (pour « Ajouter une page »). */
  pages?: JpegPage[];
};

export const canScan = true;
/** Le navigateur n'ouvre l'appareil photo qu'après un toucher : pas d'ouverture automatique. */
export const scanAuto = false;
/** Une page par prise de vue : on peut ajouter des pages au PDF. */
export const ajoutPage = true;

const MAX_COTE = 1700;

function prendrePhoto(): Promise<File | null> {
  return new Promise((ok) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("capture", "environment");
    input.style.display = "none";
    const fin = (f: File | null) => {
      input.remove();
      ok(f);
    };
    input.addEventListener("change", () => fin(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => fin(null));
    document.body.appendChild(input);
    input.click();
  });
}

async function versPage(f: File): Promise<JpegPage> {
  const img = await createImageBitmap(f, { imageOrientation: "from-image" });
  const s = Math.min(1, MAX_COTE / Math.max(img.width, img.height));
  const width = Math.round(img.width * s);
  const height = Math.round(img.height * s);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Scanner indisponible sur ce navigateur.");
  ctx.drawImage(img, 0, 0, width, height);
  img.close();
  const data = ctx.getImageData(0, 0, width, height);
  ameliorerScan(data.data);
  ctx.putImageData(data, 0, 0);
  const blob = await new Promise<Blob | null>((r) =>
    canvas.toBlob(r, "image/jpeg", 0.8),
  );
  if (!blob) throw new Error("La photo n'a pas pu être convertie.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

/** Scanne une page ; avec `ajouterA`, elle est ajoutée à la fin du PDF déjà scanné. */
export async function scanFacture(
  ajouterA?: ScanResult | null,
  prefixe = "facture",
): Promise<ScanResult | null> {
  const photo = await prendrePhoto();
  if (!photo) return null;
  const pages = [...(ajouterA?.pages ?? []), await versPage(photo)];
  const pdf = pdfFromJpegs(pages);
  const uri = URL.createObjectURL(
    new Blob([pdf as BlobPart], { type: "application/pdf" }),
  );
  return {
    uri,
    mimeType: "application/pdf",
    name: ajouterA?.name ?? `${prefixe}-${Date.now()}.pdf`,
    firstPage: ajouterA?.firstPage ?? uri,
    pages,
  };
}
