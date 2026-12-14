/**
 * « Scanner » sans bibliothèque : trouve la feuille sur la photo (coins) et la
 * redresse en rectangle (perspective corrigée), comme le scanner d'un téléphone.
 */
export type Point = { x: number; y: number };
/** Coins dans l'ordre : haut-gauche, haut-droite, bas-droite, bas-gauche. */
export type Quad = [Point, Point, Point, Point];

/** Seuil d'Otsu : sépare au mieux le papier (clair) du fond. */
function otsu(hist: number[], total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let seuil = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) ** 2;
    if (v > best) {
      best = v;
      seuil = t;
    }
  }
  return seuil;
}

/**
 * Coins de la feuille dans une image en niveaux de gris (`gris[y * w + x]`, 0-255).
 * null si aucune feuille nette (fond trop clair, feuille trop petite…).
 */
export function detecterCoins(
  gris: Uint8Array | Uint8ClampedArray,
  w: number,
  h: number,
): Quad | null {
  // flou 3×3 pour ignorer le texte et le grain
  const flou = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          s += gris[yy * w + xx];
          n++;
        }
      flou[y * w + x] = s / n;
    }
  const hist = new Array<number>(256).fill(0);
  for (const v of flou) hist[v]++;
  const seuil = otsu(hist, w * h);

  // plus grande zone claire d'un seul tenant = la feuille
  const vu = new Uint8Array(w * h);
  const pile = new Int32Array(w * h);
  let meilleure: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (vu[i] || flou[i] <= seuil) continue;
    const zone: number[] = [];
    let top = 0;
    pile[top++] = i;
    vu[i] = 1;
    while (top) {
      const k = pile[--top];
      zone.push(k);
      const x = k % w;
      const voisins = [
        x > 0 ? k - 1 : -1,
        x < w - 1 ? k + 1 : -1,
        k - w,
        k + w,
      ];
      for (const v of voisins)
        if (v >= 0 && v < w * h && !vu[v] && flou[v] > seuil) {
          vu[v] = 1;
          pile[top++] = v;
        }
    }
    if (zone.length > meilleure.length) meilleure = zone;
  }
  const part = meilleure.length / (w * h);
  if (part < 0.12 || part > 0.97) return null;

  // coins = points extrêmes selon les diagonales
  let hg = { s: Infinity, p: { x: 0, y: 0 } };
  let bd = { s: -Infinity, p: { x: 0, y: 0 } };
  let hd = { s: -Infinity, p: { x: 0, y: 0 } };
  let bg = { s: Infinity, p: { x: 0, y: 0 } };
  for (const k of meilleure) {
    const x = k % w;
    const y = (k - x) / w;
    if (x + y < hg.s) hg = { s: x + y, p: { x, y } };
    if (x + y > bd.s) bd = { s: x + y, p: { x, y } };
    if (x - y > hd.s) hd = { s: x - y, p: { x, y } };
    if (x - y < bg.s) bg = { s: x - y, p: { x, y } };
  }
  const q: Quad = [hg.p, hd.p, bd.p, bg.p];
  // la zone doit bien ressembler à une feuille (quadrilatère assez rempli)
  return part / (aire(q) / (w * h)) > 0.85 ? q : null;
}

/** Aire d'un quadrilatère (formule du lacet). */
export function aire(q: Quad): number {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Taille du rectangle redressé (en pixels de l'image d'origine), plafonnée. */
export function tailleRedressee(
  q: Quad,
  max: number,
): { width: number; height: number } {
  const lw = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  const lh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const s = Math.min(1, max / Math.max(lw, lh));
  return {
    width: Math.max(1, Math.round(lw * s)),
    height: Math.max(1, Math.round(lh * s)),
  };
}

/** Homographie qui envoie le rectangle (0,0)-(w,h) sur le quadrilatère `q`. */
export function homographie(q: Quad, w: number, h: number): number[] {
  const src: Point[] = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  // 8 équations, 8 inconnues (h33 = 1), pivot de Gauss
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++)
      if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
}

/**
 * Redresse la feuille : pixels RGBA de la photo (`src`, sw × sh) → rectangle
 * `width` × `height` (interpolation bilinéaire).
 */
export function redresser(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  q: Quad,
  width: number,
  height: number,
): Uint8ClampedArray {
  const H = homographie(q, width, height);
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const d = H[6] * x + H[7] * y + H[8];
      const u = Math.min(
        sw - 1.001,
        Math.max(0, (H[0] * x + H[1] * y + H[2]) / d),
      );
      const v = Math.min(
        sh - 1.001,
        Math.max(0, (H[3] * x + H[4] * y + H[5]) / d),
      );
      const x0 = u | 0;
      const y0 = v | 0;
      const fx = u - x0;
      const fy = v - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++)
        out[o + c] =
          (src[i00 + c] * (1 - fx) + src[i10 + c] * fx) * (1 - fy) +
          (src[i01 + c] * (1 - fx) + src[i11 + c] * fx) * fy;
      out[o + 3] = 255;
    }
  return out;
}
