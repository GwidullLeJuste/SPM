/**
 * Lecture d'un bon dans le navigateur (version ordinateur), sans IA ni serveur :
 * - PDF avec texte : PDF.js lit le texte et sa position ;
 * - PDF scanné ou photo : rendu de la page puis reconnaissance de caractères Tesseract.js (français).
 * Les fichiers de PDF.js / Tesseract sont servis par l'application (public/ocr, voir scripts/copy-ocr-assets.js)
 * et chargés seulement au premier usage.
 */
import type { OcrLine, OcrResult } from "@/lib/bonParser/types";

import { MAX_PAGES, isPdf, type ReadInput } from "./types";

type PdfTextItem = {
  str: string;
  transform: number[];
  width: number;
  height: number;
};
type PdfPage = {
  getViewport(o: { scale: number }): { width: number; height: number };
  getTextContent(): Promise<{ items: (PdfTextItem | object)[] }>;
  render(o: {
    canvasContext: CanvasRenderingContext2D;
    viewport: unknown;
    canvas?: HTMLCanvasElement;
  }): { promise: Promise<void> };
};
export type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(o: { data: ArrayBuffer }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<PdfPage>;
    }>;
  };
};
type TessLine = {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};
type TessWorker = {
  recognize(
    image: HTMLCanvasElement | HTMLImageElement,
    options?: object,
    output?: object,
  ): Promise<{
    data: {
      text: string;
      blocks: { paragraphs: { lines: TessLine[] }[] }[] | null;
    };
  }>;
  terminate(): Promise<void>;
};
type Tesseract = {
  createWorker(lang: string, oem: number, options: object): Promise<TessWorker>;
};

let langPromise: Promise<void> | null = null;
/**
 * Données du français (gzip en base64, voir scripts/copy-ocr-assets.js), déposées dans le
 * cache IndexedDB que lit le lecteur (idb-keyval : base « keyval-store », table « keyval »).
 * Évite de servir un fichier .traineddata, refusé par certains hébergeurs.
 */
function loadFrench(): Promise<void> {
  langPromise ??= fetch(`${base()}lang/fra.traineddata.gz.b64.txt`)
    .then((r) => {
      if (!r.ok) throw new Error("Données de lecture indisponibles");
      return r.text();
    })
    .then((b64) => {
      const data = Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0));
      return new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("keyval-store");
        open.onupgradeneeded = () => open.result.createObjectStore("keyval");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("keyval", "readwrite");
          tx.objectStore("keyval").put(data, "./fra.traineddata");
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    });
  langPromise.catch(() => (langPromise = null));
  return langPromise;
}

/** Dossier des fichiers du lecteur, aussi quand l'app est servie dans un sous-dossier. */
function base(): string {
  // __B : adresse de base donnée par la page ; sinon celle de l'export Expo
  // (experiments.baseUrl, ex. « /SPM » sur GitHub Pages), sinon la racine.
  const b =
    (globalThis as { __B?: string }).__B ?? (process.env.EXPO_BASE_URL || "/");
  return `${b.endsWith("/") ? b : `${b}/`}ocr/`;
}

// import() natif du navigateur (le bundler ne doit pas l'intercepter)
const nativeImport = new Function("u", "return import(u)") as (
  u: string,
) => Promise<PdfJs>;

let pdfjsPromise: Promise<PdfJs> | null = null;
export function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= nativeImport(`${base()}pdf.min.js`).then((m) => {
    m.GlobalWorkerOptions.workerSrc = `${base()}pdf.worker.min.js`;
    return m;
  });
  return pdfjsPromise;
}

let tessPromise: Promise<Tesseract> | null = null;
function loadTesseract(): Promise<Tesseract> {
  tessPromise ??= new Promise((resolve, reject) => {
    const w = globalThis as { Tesseract?: Tesseract };
    if (w.Tesseract) return resolve(w.Tesseract);
    const s = document.createElement("script");
    s.src = `${base()}tesseract.min.js`;
    s.onload = () =>
      w.Tesseract
        ? resolve(w.Tesseract)
        : reject(new Error("Lecteur de texte indisponible"));
    s.onerror = () => reject(new Error("Lecteur de texte indisponible"));
    document.head.appendChild(s);
  });
  return tessPromise;
}

async function ocrCanvases(
  images: (HTMLCanvasElement | HTMLImageElement)[],
  onProgress?: (m: string) => void,
): Promise<OcrLine[]> {
  const T = await loadTesseract();
  onProgress?.("Préparation de la lecture…");
  await loadFrench();
  const worker = await T.createWorker("fra", 1, {
    workerPath: `${base()}worker.min.js`,
    corePath: base(),
    langPath: `${base()}lang`,
    workerBlobURL: false,
    cacheMethod: "readOnly",
  });
  const lines: OcrLine[] = [];
  try {
    for (let p = 0; p < images.length; p++) {
      onProgress?.(
        images.length > 1
          ? `Lecture de la page ${p + 1}/${images.length}…`
          : "Lecture du document…",
      );
      const { data } = await worker.recognize(
        images[p],
        {},
        { blocks: true, text: true },
      );
      for (const b of data.blocks ?? [])
        for (const par of b.paragraphs)
          for (const l of par.lines) {
            const text = l.text.replace(/\s+/g, " ").trim();
            if (text)
              lines.push({
                text,
                x: l.bbox.x0,
                y: l.bbox.y0,
                w: l.bbox.x1 - l.bbox.x0,
                h: l.bbox.y1 - l.bbox.y0,
                page: p + 1,
              });
          }
    }
  } finally {
    await worker.terminate();
  }
  return lines;
}

/** Morceaux de texte PDF.js → lignes (les morceaux proches sur une même rangée sont fusionnés). */
function pdfItemsToLines(
  items: PdfTextItem[],
  pageHeight: number,
  page: number,
): OcrLine[] {
  const boxes = items
    .filter((it) => it.str && it.str.trim())
    .map((it) => {
      const h = Math.abs(it.height || it.transform[3] || 10);
      return {
        text: it.str,
        x: it.transform[4],
        y: pageHeight - it.transform[5] - h,
        w: it.width,
        h,
      };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const out: OcrLine[] = [];
  for (const b of boxes) {
    const last = out[out.length - 1];
    const sameRow =
      last &&
      Math.abs(last.y + last.h / 2 - (b.y + b.h / 2)) <
        Math.min(last.h, b.h) * 0.6;
    const gap = last ? b.x - (last.x + last.w) : Infinity;
    if (sameRow && gap < Math.max(last.h, b.h) * 1.2 && gap > -last.h) {
      last.text +=
        (gap > last.h * 0.15 && !last.text.endsWith(" ") ? " " : "") + b.text;
      last.w = b.x + b.w - last.x;
      last.h = Math.max(last.h, b.h);
    } else out.push({ ...b, page });
  }
  return out.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() }));
}

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible d'ouvrir l'image."));
    img.src = uri;
  });
}

export async function readDocument(input: ReadInput): Promise<OcrResult> {
  const { onProgress } = input;
  let lines: OcrLine[] = [];
  if (isPdf(input)) {
    onProgress?.("Ouverture du PDF…");
    const pdfjs = await loadPdfJs();
    const data = await (await fetch(input.uri)).arrayBuffer();
    const pdf = await pdfjs.getDocument({ data }).promise;
    const pages = Math.min(pdf.numPages, MAX_PAGES);
    for (let n = 1; n <= pages; n++) {
      const page = await pdf.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      lines.push(
        ...pdfItemsToLines(
          tc.items.filter((i): i is PdfTextItem => "str" in i),
          vp.height,
          n,
        ),
      );
    }
    // PDF scanné (pas de texte) : on lit l'image des pages
    if (lines.map((l) => l.text).join("").length < 80) {
      const canvases: HTMLCanvasElement[] = [];
      for (let n = 1; n <= pages; n++) {
        onProgress?.(`Préparation de la page ${n}/${pages}…`);
        const page = await pdf.getPage(n);
        const vp1 = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 2200 / vp1.width),
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Lecture impossible sur ce navigateur.");
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        canvases.push(canvas);
      }
      lines = await ocrCanvases(canvases, onProgress);
    }
  } else {
    onProgress?.("Ouverture de l'image…");
    lines = await ocrCanvases([await loadImage(input.uri)], onProgress);
  }
  return { lines, fullText: lines.map((l) => l.text).join("\n") };
}
