/**
 * Scanner dans l'appli web : l'appareil photo du téléphone (ou un fichier image sur
 * ordinateur) prend la page ; la feuille est détectée, son cadrage ajustable, puis
 * elle est redressée (perspective), passée en « mode scan » (papier blanc, encre
 * noire) et les pages sont assemblées en un PDF A4.
 */
import { ajusterCadrage } from "./cadrage.web";
import {
  ameliorerScan,
  egaliserEclairage,
  type JpegPage,
  pdfFromJpegs,
} from "./pdf-images";
import {
  detecterCoins,
  type Quad,
  redresser,
  tailleRedressee,
} from "./redresser";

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

const MAX_COTE = 1400;
/** Photo gardée pour le redressement (un peu plus grande que la page finale). */
const MAX_PHOTO = 1600;
/** Image réduite pour chercher la feuille (rapide). */
const MAX_DETECTION = 360;

/** « Ajuster les coins » après la photo (sinon : redressement automatique). */
const CADRAGE_MANUEL = true;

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

/**
 * Libère tout de suite la mémoire d'un canvas : Safari sur iPhone la garde
 * longtemps et ferme la page (écran blanc) quand il y en a trop.
 */
function liberer(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

function canvasDe(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Scanner indisponible sur ce navigateur.");
  return { c, ctx };
}

/** Image de la photo : createImageBitmap si possible, sinon une balise <img>. */
async function decoder(
  f: File,
): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(f, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(f);
      } catch {
        // on essaie avec <img>
      }
    }
  }
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return Object.assign(img, {
      width: img.naturalWidth,
      height: img.naturalHeight,
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Photo → canvas (orientation de l'appareil respectée, taille limitée). */
async function chargerPhoto(f: File): Promise<HTMLCanvasElement> {
  const img = await decoder(f);
  if (!img.width || !img.height) throw new Error("photo illisible");
  const s = Math.min(1, MAX_PHOTO / Math.max(img.width, img.height));
  const { c, ctx } = canvasDe(
    Math.round(img.width * s),
    Math.round(img.height * s),
  );
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if ("close" in img && typeof img.close === "function") img.close();
  return c;
}

/** Coins de la feuille sur la photo ; à défaut, un cadre un peu en retrait. */
function trouverFeuille(photo: HTMLCanvasElement): Quad {
  const s = Math.min(1, MAX_DETECTION / Math.max(photo.width, photo.height));
  const w = Math.max(1, Math.round(photo.width * s));
  const h = Math.max(1, Math.round(photo.height * s));
  const { c, ctx } = canvasDe(w, h);
  ctx.drawImage(photo, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  liberer(c);
  const gris = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++)
    gris[i] =
      (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  const q = detecterCoins(gris, w, h);
  if (q) return q.map((p) => ({ x: p.x / s, y: p.y / s })) as Quad;
  const mx = photo.width * 0.06;
  const my = photo.height * 0.06;
  return [
    { x: mx, y: my },
    { x: photo.width - mx, y: my },
    { x: photo.width - mx, y: photo.height - my },
    { x: mx, y: photo.height - my },
  ];
}

async function versPage(photo: HTMLCanvasElement, q: Quad): Promise<JpegPage> {
  const src = photo
    .getContext("2d", { willReadFrequently: true })!
    .getImageData(0, 0, photo.width, photo.height);
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
  const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  q = q.map((p) => ({
    x: p.x + (cx - p.x) * 0.012,
    y: p.y + (cy - p.y) * 0.012,
  })) as Quad;
  const { width, height } = tailleRedressee(q, MAX_COTE);
  const px = redresser(src.data, photo.width, photo.height, q, width, height);
  egaliserEclairage(px, width, height);
  ameliorerScan(px);
  const { c, ctx } = canvasDe(width, height);
  const sortie = ctx.createImageData(width, height);
  sortie.data.set(px);
  ctx.putImageData(sortie, 0, 0);
  const blob = await new Promise<Blob | null>((r) =>
    c.toBlob(r, "image/jpeg", 0.8),
  );
  liberer(c);
  if (!blob) throw new Error("La photo n'a pas pu être convertie.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

/** Scanne une page ; avec `ajouterA`, elle est ajoutée à la fin du PDF déjà scanné. */
export async function scanFacture(
  ajouterA?: ScanResult | null,
  prefixe = "facture",
): Promise<ScanResult | null> {
  const fichier = await prendrePhoto();
  if (!fichier) return null;
  const photo = await chargerPhoto(fichier);
  const entiere: Quad = [
    { x: 0, y: 0 },
    { x: photo.width, y: 0 },
    { x: photo.width, y: photo.height },
    { x: 0, y: photo.height },
  ];
  let q: Quad | null = entiere;
  try {
    const auto = trouverFeuille(photo);
    q = CADRAGE_MANUEL ? await ajusterCadrage(photo, auto) : auto;
  } catch {
    // détection ou écran de cadrage en échec : on garde la photo entière
  }
  if (!q) {
    liberer(photo);
    return scanFacture(ajouterA, prefixe); // « Reprendre » : nouvelle photo
  }
  let page: JpegPage;
  try {
    page = await versPage(photo, q);
  } catch {
    page = await versPage(photo, entiere);
  } finally {
    liberer(photo);
  }
  const pages = [...(ajouterA?.pages ?? []), page];
  const pdf = pdfFromJpegs(pages);
  const uri = URL.createObjectURL(
    new Blob([pdf as BlobPart], { type: "application/pdf" }),
  );
  return {
    uri,
    mimeType: "application/pdf",
    name: ajouterA?.name ?? `${prefixe}-${Date.now()}.pdf`,
    firstPage:
      ajouterA?.firstPage ??
      URL.createObjectURL(
        new Blob([page.bytes as BlobPart], { type: "image/jpeg" }),
      ),
    pages,
  };
}
