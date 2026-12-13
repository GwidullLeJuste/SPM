/**
 * Vue "mise en page" d'un résultat d'OCR : lignes, rangées (lignes à la même hauteur),
 * recherche de libellés approximative et lecture des valeurs voisines.
 * Fonctionne aussi avec du texte brut (une ligne de texte = une rangée).
 */
import { afterLabel, fuzzyFind, norm } from "./normalize";
import type { OcrLine, OcrResult } from "./types";

export interface DocLine extends OcrLine {
  /** Texte normalisé (majuscules sans accents) */
  n: string;
  /** Index dans doc.lines */
  i: number;
  /** Index de la rangée */
  row: number;
}

export interface Row {
  page: number;
  y: number;
  h: number;
  lines: DocLine[];
  /** Texte de la rangée : segments séparés par deux espaces */
  text: string;
  n: string;
  i: number;
}

export interface LabelHit {
  line: DocLine;
  /** Texte situé après le libellé dans la même ligne */
  rest: string;
}

/** Construit un OcrResult à partir de texte brut (coordonnées fictives). */
export function ocrFromText(text: string): OcrResult {
  const lines: OcrLine[] = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    // On découpe les colonnes séparées par 3 espaces ou plus (texte "mis en page").
    let x = 0;
    for (const part of raw.split(/(\s{3,})/)) {
      if (/^\s+$/.test(part) || !part) {
        x += part.length;
        continue;
      }
      lines.push({
        text: part.trim(),
        x: x * 10,
        y: idx * 20,
        w: part.length * 10,
        h: 16,
        page: 1,
      });
      x += part.length;
    }
  });
  return { lines, fullText: text };
}

export class Doc {
  readonly lines: DocLine[];
  readonly rows: Row[];
  readonly fullText: string;
  /** Texte complet normalisé, rangée par rangée */
  readonly n: string;

  constructor(ocr: OcrResult) {
    const sorted = [...ocr.lines]
      .filter((l) => l.text && l.text.trim())
      .sort(
        (a, b) =>
          a.page - b.page || a.y + a.h / 2 - (b.y + b.h / 2) || a.x - b.x,
      );
    // Regroupement en rangées : centres verticaux proches sur la même page
    const rows: Row[] = [];
    for (const l of sorted) {
      const cy = l.y + l.h / 2;
      const last = rows[rows.length - 1];
      if (
        last &&
        last.page === l.page &&
        Math.abs(cy - (last.y + last.h / 2)) <=
          Math.max(4, Math.min(last.h, l.h) * 0.55)
      ) {
        last.lines.push(l as DocLine);
        continue;
      }
      rows.push({
        page: l.page,
        y: l.y,
        h: l.h,
        lines: [l as DocLine],
        text: "",
        n: "",
        i: rows.length,
      });
    }
    const lines: DocLine[] = [];
    for (const r of rows) {
      r.lines.sort((a, b) => a.x - b.x);
      r.lines = r.lines.map((l) => {
        const dl: DocLine = {
          ...l,
          text: l.text.trim(),
          n: norm(l.text),
          i: lines.length,
          row: r.i,
        };
        lines.push(dl);
        return dl;
      });
      r.text = r.lines.map((l) => l.text).join("  ");
      r.n = norm(r.text);
    }
    this.lines = lines;
    this.rows = rows;
    this.fullText = rows.map((r) => r.text).join("\n");
    this.n = rows.map((r) => r.n).join("\n");
  }

  /** Recherche d'un libellé (approximatif) dans les lignes. */
  findLabel(
    labels: string | string[],
    opts: {
      from?: number;
      to?: number;
      tol?: number;
      startOnly?: boolean;
      minX?: number;
      maxX?: number;
    } = {},
  ): LabelHit | null {
    const list = Array.isArray(labels) ? labels : [labels];
    for (const label of list) {
      for (const l of this.lines) {
        if (opts.from !== undefined && l.i < opts.from) continue;
        if (opts.to !== undefined && l.i > opts.to) continue;
        if (opts.minX !== undefined && l.x + l.w < opts.minX) continue;
        if (opts.maxX !== undefined && l.x > opts.maxX) continue;
        const m = fuzzyFind(l.text, label, opts.tol);
        if (!m) continue;
        if (opts.startOnly && m.start > 3) continue;
        const rest = afterLabel(l.text, label, opts.tol) ?? "";
        return { line: l, rest };
      }
    }
    return null;
  }

  /** Toutes les occurrences d'un libellé. */
  findAll(label: string, tol?: number): LabelHit[] {
    const out: LabelHit[] = [];
    for (const l of this.lines) {
      if (fuzzyFind(l.text, label, tol))
        out.push({ line: l, rest: afterLabel(l.text, label, tol) ?? "" });
    }
    return out;
  }

  rowOf(l: DocLine): Row {
    return this.rows[l.row];
  }

  /** Lignes de la même rangée situées à droite de `l`. */
  rightOf(l: DocLine): DocLine[] {
    return this.rowOf(l).lines.filter((o) => o.x > l.x && o !== l);
  }

  /**
   * Lignes situées sous `l` dans la même colonne (chevauchement horizontal),
   * dans l'ordre vertical, sur la même page.
   */
  below(
    l: { x: number; w: number; y: number; h: number; page: number; i?: number },
    opts: {
      maxRows?: number;
      minX?: number;
      maxX?: number;
      slack?: number;
    } = {},
  ): DocLine[] {
    const slack = opts.slack ?? 0;
    const x0 = opts.minX ?? l.x - slack;
    const x1 = opts.maxX ?? l.x + l.w + slack;
    const out: DocLine[] = [];
    const startRow = this.rows.findIndex(
      (r) => r.page === l.page && r.y + r.h / 2 > l.y + l.h * 0.8,
    );
    if (startRow < 0) return out;
    const maxRows = opts.maxRows ?? 6;
    for (
      let r = startRow;
      r < this.rows.length && r < startRow + maxRows;
      r++
    ) {
      const row = this.rows[r];
      if (row.page !== l.page) break;
      for (const o of row.lines) {
        if (o.x + o.w >= x0 && o.x <= x1) out.push(o);
      }
    }
    return out;
  }

  /**
   * Valeur associée à un libellé : texte après le libellé dans la ligne,
   * sinon la ligne à droite sur la même rangée, sinon la ligne en dessous.
   */
  valueOf(
    labels: string | string[],
    opts: { tol?: number; below?: boolean } = {},
  ): { value: string; hit: LabelHit } | null {
    const hit = this.findLabel(labels, { tol: opts.tol });
    if (!hit) return null;
    if (hit.rest) return { value: hit.rest, hit };
    const right = this.rightOf(hit.line)[0];
    if (right) return { value: right.text, hit };
    if (opts.below !== false) {
      const b = this.below(hit.line, { maxRows: 2, slack: hit.line.w })[0];
      if (b) return { value: b.text, hit };
    }
    return { value: "", hit };
  }

  /** Lignes dont le centre vertical est entre deux ordonnées (même page). */
  between(page: number, yTop: number, yBottom: number): DocLine[] {
    return this.lines.filter(
      (l) => l.page === page && l.y + l.h / 2 > yTop && l.y + l.h / 2 < yBottom,
    );
  }

  /** Hauteur de ligne médiane (pour les tolérances en pixels). */
  get lineHeight(): number {
    const hs = this.lines.map((l) => l.h).sort((a, b) => a - b);
    return hs.length ? hs[Math.floor(hs.length / 2)] : 16;
  }
}
