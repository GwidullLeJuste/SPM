/**
 * PDF minimal à partir de photos JPEG (une photo par page A4, centrée, sans marge
 * perdue) : sert au scanner de l'appli web, sans bibliothèque.
 */
export type JpegPage = { bytes: Uint8Array; width: number; height: number };

const A4 = { w: 595.28, h: 841.89 };
const enc = new TextEncoder();
const n = (v: number) => (Math.round(v * 100) / 100).toString();

export function pdfFromJpegs(pages: JpegPage[]): Uint8Array {
  if (!pages.length) throw new Error("Aucune page à mettre dans le PDF.");
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (c: Uint8Array | string) => {
    const b = typeof c === "string" ? enc.encode(c) : c;
    chunks.push(b);
    size += b.length;
  };
  const obj = (id: number, ...body: (Uint8Array | string)[]) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
    body.forEach(push);
    push("\nendobj\n");
  };

  // 1 : catalogue, 2 : pages, puis 3 objets par page (page, image, contenu)
  const pageId = (i: number) => 3 + i * 3;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(
    2,
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages
      .map((_, i) => `${pageId(i)} 0 R`)
      .join(" ")}] >>`,
  );
  pages.forEach((p, i) => {
    const id = pageId(i);
    const scale = Math.min(A4.w / p.width, A4.h / p.height);
    const w = p.width * scale;
    const h = p.height * scale;
    const content = `q ${n(w)} 0 0 ${n(h)} ${n((A4.w - w) / 2)} ${n((A4.h - h) / 2)} cm /Im0 Do Q`;
    obj(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
    );
    obj(
      id + 1,
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`,
      p.bytes,
      "\nendstream",
    );
    obj(
      id + 2,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  const count = 3 + pages.length * 3;
  const xref = size;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++)
    push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );

  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/**
 * Effet « scanner » : étire la luminosité pour que le papier devienne blanc et
 * l'encre bien noire, sans changer les teintes (pixels RGBA modifiés sur place).
 */
export function ameliorerScan(px: Uint8ClampedArray): void {
  const lum = (i: number) =>
    (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
  const hist = new Array<number>(256).fill(0);
  const total = px.length / 4;
  for (let i = 0; i < px.length; i += 4) hist[lum(i) | 0]++;
  const seuil = (part: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= total * part) return v;
    }
    return 255;
  };
  const noir = Math.min(seuil(0.01), 120);
  // le papier occupe la majorité de l'image : son gris devient blanc
  const blanc = Math.max(noir + 40, seuil(0.6));
  for (let i = 0; i < px.length; i += 4) {
    const l = lum(i);
    const cible = Math.min(
      255,
      Math.max(0, ((l - noir) * 255) / (blanc - noir)),
    );
    // même facteur sur les trois couleurs : la teinte est gardée
    const f = l > 0 ? cible / l : 0;
    px[i] *= f;
    px[i + 1] *= f;
    px[i + 2] *= f;
  }
}
