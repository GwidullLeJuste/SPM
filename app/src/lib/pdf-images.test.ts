import { ameliorerScan, egaliserEclairage, pdfFromJpegs } from "./pdf-images";

const fauxJpeg = (n: number) => ({
  bytes: new Uint8Array(n).fill(0xff),
  width: 100,
  height: 200,
});

describe("pdfFromJpegs", () => {
  it("crée un PDF valide, une page par photo, avec une table xref juste", () => {
    const pdf = pdfFromJpegs([fauxJpeg(50), fauxJpeg(30)]);
    const txt = new TextDecoder("latin1").decode(pdf);
    expect(txt.startsWith("%PDF-1.4")).toBe(true);
    expect(txt).toContain("/Count 2");
    expect(txt.match(/\/Subtype \/Image/g)).toHaveLength(2);
    expect(txt.trimEnd().endsWith("%%EOF")).toBe(true);
    // startxref pointe sur « xref » et chaque entrée sur « id 0 obj »
    const xref = Number(txt.match(/startxref\n(\d+)/)![1]);
    expect(txt.slice(xref, xref + 4)).toBe("xref");
    const entrees = txt.slice(xref).match(/^(\d{10}) 00000 n $/gm)!;
    expect(entrees).toHaveLength(8);
    entrees.forEach((e: string, i: number) => {
      const at = Number(e.slice(0, 10));
      expect(txt.slice(at, at + 10)).toMatch(new RegExp(`^${i + 1} 0 obj`));
    });
  });

  it("refuse un PDF sans page", () => {
    expect(() => pdfFromJpegs([])).toThrow();
  });
});

describe("ameliorerScan", () => {
  it("rend le papier blanc et l'encre noire", () => {
    const px = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i++) {
      const v = i < 10 ? 60 : 180; // 10 % d'encre, le reste du papier grisâtre
      px.set([v, v, v, 255], i * 4);
    }
    ameliorerScan(px);
    expect(px[0]).toBe(0);
    expect(px[99 * 4]).toBe(255);
    expect(px[99 * 4 + 3]).toBe(255);
  });
});

describe("egaliserEclairage", () => {
  it("rend le papier aussi clair en haut (éclairé) qu'en bas (dans l'ombre)", () => {
    const w = 64;
    const h = 128;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = 220 - y / 2; // l'ombre s'assombrit vers le bas
        px.set([v, v, v, 255], (y * w + x) * 4);
      }
    egaliserEclairage(px, w, h);
    const haut = px[(10 * w + 30) * 4];
    const bas = px[(120 * w + 30) * 4];
    expect(Math.abs(haut - bas)).toBeLessThan(15);
  });
});
