import {
  detecterCoins,
  homographie,
  redresser,
  tailleRedressee,
  type Quad,
} from "./redresser";

/** Fond sombre, feuille claire en forme de trapèze (photo prise de biais). */
function photo(w: number, h: number, q: Quad): Uint8Array {
  const g = new Uint8Array(w * h).fill(60);
  const dedans = (x: number, y: number) => {
    for (let i = 0; i < 4; i++) {
      const a = q[i];
      const b = q[(i + 1) % 4];
      if ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) < 0) return false;
    }
    return true;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (dedans(x, y)) g[y * w + x] = 215;
  // un peu de « texte » sur la feuille
  for (let x = 90; x < 200; x++) g[150 * w + x] = 30;
  return g;
}

describe("detecterCoins", () => {
  it("trouve les 4 coins d'une feuille prise de biais", () => {
    const q: Quad = [
      { x: 70, y: 40 },
      { x: 260, y: 60 },
      { x: 280, y: 330 },
      { x: 40, y: 300 },
    ];
    const c = detecterCoins(photo(320, 360, q), 320, 360)!;
    expect(c).not.toBeNull();
    c.forEach((p, i) => {
      expect(Math.abs(p.x - q[i].x)).toBeLessThanOrEqual(4);
      expect(Math.abs(p.y - q[i].y)).toBeLessThanOrEqual(4);
    });
  });

  it("renvoie null sans feuille visible", () => {
    expect(
      detecterCoins(new Uint8Array(100 * 100).fill(120), 100, 100),
    ).toBeNull();
  });
});

describe("homographie / redresser", () => {
  it("envoie les coins du rectangle sur ceux de la feuille", () => {
    const q: Quad = [
      { x: 10, y: 5 },
      { x: 90, y: 15 },
      { x: 95, y: 120 },
      { x: 3, y: 100 },
    ];
    const H = homographie(q, 50, 80);
    const map = (x: number, y: number) => {
      const d = H[6] * x + H[7] * y + H[8];
      return [
        (H[0] * x + H[1] * y + H[2]) / d,
        (H[3] * x + H[4] * y + H[5]) / d,
      ];
    };
    [
      [0, 0],
      [50, 0],
      [50, 80],
      [0, 80],
    ].forEach(([x, y], i) => {
      const [u, v] = map(x, y);
      expect(u).toBeCloseTo(q[i].x, 6);
      expect(v).toBeCloseTo(q[i].y, 6);
    });
  });

  it("le rectangle redressé ne garde que la feuille", () => {
    const w = 120;
    const h = 120;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = x >= 20 && x < 100 && y >= 30 && y < 90 ? 250 : 10;
        src.set([v, v, v, 255], (y * w + x) * 4);
      }
    const q: Quad = [
      { x: 20, y: 30 },
      { x: 99, y: 30 },
      { x: 99, y: 89 },
      { x: 20, y: 89 },
    ];
    const { width, height } = tailleRedressee(q, 1000);
    const out = redresser(src, w, h, q, width, height);
    for (let i = 0; i < out.length; i += 4) expect(out[i]).toBeGreaterThan(200);
  });
});
