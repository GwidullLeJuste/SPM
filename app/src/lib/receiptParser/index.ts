/**
 * Lecteur de tickets de caisse et de factures fournisseur, SANS IA.
 *
 * Entrée : le texte lu sur la photo par l'OCR du téléphone (ML Kit, voir services/ocr.ts),
 * avec ou sans coordonnées des lignes. Sortie : les champs pré-remplis de la note de frais
 * (`ExtractedReceipt`), que l'ouvrier vérifie et corrige avant l'envoi.
 *
 * Principe : uniquement des règles (mots-clés, formats de montants / dates, liste d'enseignes).
 * Rien n'est inventé : un champ introuvable reste vide et un avertissement est ajouté.
 */
import type { ExpenseCategory, ExtractedReceipt } from "@/types/models";

import {
  type AmountMatch,
  approxSubstringDistance,
  compact,
  findAmounts,
  findDates,
  findPercents,
  fixOcrDigits,
  isoOf,
  normUpper,
  round2,
  titleCase,
  toKey,
} from "./normalize";
import { SUPPLIERS, type SupplierDef } from "./suppliers";

export { SUPPLIERS } from "./suppliers";
export type { SupplierDef } from "./suppliers";
export {
  findAmounts,
  findDates,
  findPercents,
  titleCase,
  toKey,
  fixOcrDigits,
} from "./normalize";

/* ------------------------------------------------------------------ */
/* Types d'entrée                                                      */
/* ------------------------------------------------------------------ */

/** Ligne OCR (compatible avec `OcrResult.lines` de services/ocr.ts). */
export interface ReceiptOcrLine {
  text: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  page?: number;
}

/** Résultat OCR (compatible avec `OcrResult` de services/ocr.ts). */
export interface ReceiptOcrInput {
  lines?: ReceiptOcrLine[];
  fullText?: string;
}

export interface ParseReceiptOptions {
  /** « Aujourd'hui » (pour écarter les dates futures). Défaut : la date du téléphone. */
  today?: Date | string;
}

/* ------------------------------------------------------------------ */
/* Lignes                                                              */
/* ------------------------------------------------------------------ */

interface Segment {
  start: number;
  end: number;
  /** centre horizontal (si coordonnées) */
  cx?: number;
}

export interface ReceiptRow {
  index: number;
  /** texte d'origine (morceaux d'une même ligne visuelle joints par 2 espaces) */
  text: string;
  /** majuscules sans accents, OCR corrigé dans les mots (même longueur que `text`) */
  key: string;
  segments: Segment[];
  amounts: AmountMatch[];
  /** hauteur moyenne des caractères (si coordonnées) */
  h?: number;
}

function makeRow(
  index: number,
  parts: { text: string; cx?: number }[],
  h?: number,
): ReceiptRow {
  let text = "";
  const segments: Segment[] = [];
  for (const p of parts) {
    if (text) text += "  ";
    const start = text.length;
    text += p.text;
    segments.push({ start, end: text.length, cx: p.cx });
  }
  return {
    index,
    text,
    key: toKey(text),
    segments,
    amounts: findAmounts(text),
    h,
  };
}

/**
 * Regroupe les lignes OCR en lignes visuelles du ticket. Avec coordonnées, les morceaux à la
 * même hauteur (« TOTAL » à gauche, « 45,90 » à droite) sont fusionnés, de gauche à droite.
 */
export function buildRows(input: ReceiptOcrInput | string): ReceiptRow[] {
  const src = typeof input === "string" ? { fullText: input } : input;
  const lines = (src.lines ?? []).filter(
    (l) => l && typeof l.text === "string" && l.text.trim(),
  );
  const rows: ReceiptRow[] = [];

  if (lines.length === 0) {
    const text = src.fullText ?? "";
    for (const t of text.split(/\r?\n/)) {
      if (t.trim()) rows.push(makeRow(rows.length, [{ text: t.trim() }]));
    }
    return rows;
  }

  const geometry = lines.some((l) => (l.h ?? 0) > 0 && typeof l.y === "number");
  if (!geometry) {
    for (const l of lines) {
      for (const t of l.text.split(/\r?\n/)) {
        if (t.trim()) rows.push(makeRow(rows.length, [{ text: t.trim() }]));
      }
    }
    return rows;
  }

  const items = lines.map((l, i) => {
    const h = l.h && l.h > 0 ? l.h : 1;
    const y = l.y ?? 0;
    const x = l.x ?? 0;
    const w = l.w ?? 0;
    return {
      text: l.text.replace(/\s*\n\s*/g, " ").trim(),
      page: l.page ?? 0,
      cy: y + h / 2,
      h,
      x,
      cx: x + w / 2,
      i,
    };
  });
  items.sort((a, b) => a.page - b.page || a.cy - b.cy || a.x - b.x);

  type Group = { page: number; cy: number; h: number; members: typeof items };
  const groups: Group[] = [];
  for (const it of items) {
    const g = groups[groups.length - 1];
    if (
      g &&
      g.page === it.page &&
      Math.abs(it.cy - g.cy) <= 0.55 * Math.min(it.h, g.h)
    ) {
      g.members.push(it);
      const n = g.members.length;
      g.cy = (g.cy * (n - 1) + it.cy) / n;
      g.h = (g.h * (n - 1) + it.h) / n;
    } else {
      groups.push({ page: it.page, cy: it.cy, h: it.h, members: [it] });
    }
  }
  for (const g of groups) {
    g.members.sort((a, b) => a.x - b.x);
    rows.push(
      makeRow(
        rows.length,
        g.members.map((m) => ({ text: m.text, cx: m.cx })),
        g.h,
      ),
    );
  }
  return rows;
}

const money = (r: ReceiptRow) => r.amounts.filter((a) => a.kind === "money");
const MAX_AMOUNT = 100000;

type Span = { start: number; end: number };
function spans(re: RegExp, s: string): Span[] {
  const g = new RegExp(
    re.source,
    re.flags.includes("g") ? re.flags : re.flags + "g",
  );
  const out: Span[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(s))) {
    out.push({ start: m.index, end: m.index + m[0].length });
    if (m[0].length === 0) g.lastIndex++;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* En-têtes de tableaux (TVA / totaux)                                 */
/* ------------------------------------------------------------------ */

type ColLabel = "rate" | "ht" | "tva" | "ttc";

const COL_RE =
  /CODE\s*T\.?V\.?A|TAUX\s*(DE\s*)?T\.?V\.?A|T\.?V\.?A\.?\s*%|%\s*T\.?V\.?A|\bTAUX\b|\bTX\b|\bCODE\b|MONTANT\s*H\.?T\b|TOTAL\s*H\.?T\b|\bH\.?T\b|\bBASE\b|HORS\s*TAXES?|MONTANT\s*T\.?V\.?A|\bMT\s*T\.?V\.?A|TOTAL\s*T\.?V\.?A|\bT\.?V\.?A\b|MONTANT\s*T\.?T\.?C|TOTAL\s*T\.?T\.?C|\bT\.?T\.?C\b|NET\s*A\s*PAYER/g;

function colLabels(key: string): ColLabel[] {
  const out: ColLabel[] = [];
  for (const m of key.match(COL_RE) ?? []) {
    if (/CODE|TAUX|%|\bTX\b/.test(m)) out.push("rate");
    else if (/T\.?T\.?C|PAYER/.test(m)) out.push("ttc");
    else if (/H\.?T|BASE|HORS/.test(m)) out.push("ht");
    else out.push("tva");
  }
  return out;
}

const ITEM_HEADER_RE =
  /DESIGNATION|LIBELLE|ARTICLE|\bQTE\b|QUANTITE|\bREF\b|REFERENCE|\bP\.?U\b|PRIX\s*UNIT/;

/** En-tête d'un tableau de TVA / de totaux (« TAUX  HT  TVA  TTC »), sinon null. */
function tableHeader(row: ReceiptRow): ColLabel[] | null {
  if (money(row).length > 0 || ITEM_HEADER_RE.test(row.key)) return null;
  const labels = colLabels(row.key);
  const moneyCols = labels.filter((l) => l !== "rate");
  if (
    moneyCols.length < 2 &&
    !(moneyCols.length === 1 && labels.includes("rate"))
  )
    return null;
  if (!labels.includes("tva") && !labels.includes("ttc")) return null;
  return labels;
}

/** Associe les montants d'une ligne de tableau aux colonnes de l'en-tête. */
function mapColumns(
  labels: ColLabel[],
  amounts: AmountMatch[],
): Partial<Record<ColLabel, number>> | null {
  const moneyCols = labels.filter((l) => l !== "rate");
  let vals = amounts.map((a) => a.value);
  // taux écrit sans « % » (« 20,00  38,25  7,65  45,90 »)
  if (
    vals.length === moneyCols.length + 1 &&
    labels.includes("rate") &&
    VALID_RATES.includes(vals[0])
  ) {
    vals = vals.slice(1);
  }
  if (vals.length !== moneyCols.length) return null;
  const out: Partial<Record<ColLabel, number>> = {};
  moneyCols.forEach((c, i) => {
    if (out[c] === undefined || c === "ttc") out[c] = vals[i];
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* TVA                                                                 */
/* ------------------------------------------------------------------ */

export const VALID_RATES = [20, 10, 5.5, 2.1, 8.5, 7, 19.6, 13];

const VAT_KW = /\bT\s?\.?\s?V\s?\.?\s?A\b/;
const VAT_NOT_AMOUNT =
  /INTRA|N\s*°\s*T\.?V\.?A|NUMERO|IDENTIFI|NON\s*APPLICABLE|EXONER|AUTOLIQUID|\bFR\s*\d{2}/;

interface VatResult {
  montantTVA?: number;
  tauxTVA?: number;
  rates: number[];
  totalHT?: number;
}

function near(a: number, b: number, tol = 0.02): boolean {
  return Math.abs(a - b) <= Math.max(tol, Math.abs(b) * 0.005);
}

function findVat(rows: ReceiptRow[]): VatResult {
  const byRate = new Map<number, number>();
  let explicitTotal: number | undefined;
  let explicitOther: number | undefined;
  let totalHT: number | undefined;
  let header: { labels: ColLabel[]; row: number } | null = null;
  const loneRates = new Set<number>();

  for (const row of rows) {
    const key = row.key;
    const h = tableHeader(row);
    if (h) {
      header = { labels: h, row: row.index };
      continue;
    }
    if (header && row.index - header.row > 6) header = null;

    const mon = money(row).filter((a) => a.value > 0);

    // Total HT (contrôle de cohérence du TTC)
    const ht = /(TOTAL|MONTANT|MT|NET)\s*H\.?T\b|TOTAL\s*HORS\s*TAXES?/.exec(
      key,
    );
    if (ht && totalHT === undefined) {
      const after = mon.find((a) => a.start >= ht.index + ht[0].length);
      if (
        after &&
        !/T\.?V\.?A|T\.?T\.?C/.test(
          key.slice(ht.index + ht[0].length, after.start),
        )
      ) {
        totalHT = after.value;
      }
    }

    const hasVatKw = VAT_KW.test(key) && !VAT_NOT_AMOUNT.test(key);
    if (!hasVatKw && !header) continue;

    let rateMatches: { value: number; start: number; end: number }[] =
      findPercents(row.text).filter((r) => VALID_RATES.includes(r.value));
    let mon2 = mon;
    if (
      rateMatches.length === 0 &&
      hasVatKw &&
      mon.length >= 2 &&
      VALID_RATES.includes(mon[0].value)
    ) {
      // « TVA 20,00  7,65 » sans le signe %
      const r = mon[0];
      const rest = mon.slice(1);
      if (
        rest.some((y) =>
          rest.some(
            (x) =>
              x !== y &&
              (near((x.value * r.value) / 100, y.value) ||
                near((x.value * r.value) / (100 + r.value), y.value)),
          ),
        )
      ) {
        rateMatches = [r];
        mon2 = rest;
      }
    }
    // pourcentages non reconnus comme taux (ex. remise 15 %) : ignorés
    for (const r of rateMatches) if (hasVatKw) loneRates.add(r.value);

    if (rateMatches.length === 0) {
      // Pas de taux : « TOTAL TVA 8,56 », « MONTANT TVA : 24,00 », ligne TOTAL d'un tableau
      if (header) {
        const map = mapColumns(header.labels, mon);
        if (
          map?.tva !== undefined &&
          (/TOTAL|CUMUL|\bTOT\b/.test(key) || !header.labels.includes("rate"))
        ) {
          explicitTotal = map.tva;
          continue;
        }
      }
      if (hasVatKw) {
        const kw = spans(VAT_KW, key).pop();
        const after = kw ? mon.find((a) => a.start >= kw.end) : undefined;
        if (
          after &&
          kw &&
          !/H\.?T\b|T\.?T\.?C|TOTAL/.test(key.slice(kw.end, after.start))
        ) {
          if (
            /TOTAL|MONTANT|\bMT\b|CUMUL|DONT/.test(key.slice(0, kw.start)) ||
            mon.length === 1
          ) {
            if (/TOTAL|CUMUL/.test(key.slice(0, kw.start)))
              explicitTotal = after.value;
            else if (explicitOther === undefined) explicitOther = after.value;
          }
        }
      }
      continue;
    }
    if (rateMatches.length > 1) continue; // plusieurs taux sur une ligne fusionnée : ambigu
    const rate = rateMatches[0].value;
    if (byRate.has(rate)) continue;

    let tva: number | undefined;
    const map = header ? mapColumns(header.labels, mon2) : null;
    if (map?.tva !== undefined) tva = map.tva;
    else if (mon2.length === 1) {
      if (hasVatKw || header?.labels.includes("tva")) tva = mon2[0].value;
    } else if (mon2.length >= 2) {
      // cherche le couple cohérent HT -> TVA ou TTC -> TVA
      for (const y of mon2) {
        if (tva !== undefined) break;
        for (const x of mon2) {
          if (x === y || x.value <= y.value) continue;
          if (
            near((x.value * rate) / 100, y.value) ||
            near((x.value * rate) / (100 + rate), y.value)
          ) {
            tva = y.value;
            break;
          }
        }
      }
      // « TVA 20% 7,65 » suivi d'autres montants : premier montant après le taux
      if (tva === undefined && hasVatKw) {
        const after = mon2.find((a) => a.start >= rateMatches[0].end);
        if (after) tva = Math.min(...mon2.map((a) => a.value));
      }
    }
    if (tva !== undefined && tva > 0) byRate.set(rate, tva);
  }

  const rates = [...byRate.keys()];
  const sum = rates.length
    ? round2([...byRate.values()].reduce((a, b) => a + b, 0))
    : undefined;
  const montantTVA = explicitTotal ?? sum ?? explicitOther;
  let tauxTVA: number | undefined;
  if (rates.length === 1) tauxTVA = rates[0];
  else if (
    rates.length === 0 &&
    montantTVA !== undefined &&
    loneRates.size === 1
  )
    tauxTVA = [...loneRates][0];
  return { montantTVA, tauxTVA, rates, totalHT };
}

/* ------------------------------------------------------------------ */
/* Montant total                                                       */
/* ------------------------------------------------------------------ */

const TOTAL_KW: [RegExp, number][] = [
  [/TOTAL\s*T\.?T\.?C/, 10],
  [/NET\s*A\s*PAYER/, 10],
  [/MONTANT\s*T\.?T\.?C/, 9],
  [/\bA\s*PAYER\b/, 9],
  [/TOTAL\s*(A\s*PAYER|EUR|€|NET|DU\b|GENERAL|CLIENT|FACTURE)/, 9],
  [/\bTOTAL\b(?!\s*(ENERGIES|ACCESS|FINA))/, 8],
  [/\bT\.?T\.?C\b/, 6],
  [
    /CARTE\s*BANCAIRE|CARTE\s*BLEUE|\bCB\b|\bC\.B\b|\bVISA\b|MASTERCARD|MAESTRO|SANS\s*CONTACT|\bCARTE\b|\bDEBIT\b/,
    6,
  ],
  [/\bMONTANT\b/, 5],
  [/\bPAYE\b|REGLEMENT|PAIEMENT|\bREGLE\b/, 5],
  [/ESPECES|\bESP\b|CHEQUE/, 4],
];

/** Mots qui disqualifient un montant (sous-total, HT, TVA, monnaie rendue, remise…) */
const NOT_TOTAL =
  /SOUS[\s.-]*TOTAL|S\s*\/\s*TOTAL|\bS\.\s*TOTAL|\bH\.?T\b|HORS\s*TAXE|RENDU|MONNAIE|\bT\.?V\.?A\b|\bTAUX\b|REMISE|ECONOMI|AVANTAGE|FIDELIT|CAGNOTTE|\bPOINTS?\b|\bBASE\b|ACOMPTE|DEJA\s*(REGLE|PAYE|VERSE)|\bDONT\b|CAPITAL|\bLITRES?\b|\bVOLUME\b|PRIX\s*(AU\s*)?LITRE|\bP\.?U\b|\bQTE\b|AUTORISATION|\bAUTO\b/;

const ROW_NOT_AMOUNT = /CAPITAL|SIRET|SIREN|\bRCS\b|\bAPE\b|\bNAF\b|TEL|FAX/;

interface TotalCandidate {
  value: number;
  weight: number;
  row: number;
}

/** Ligne qui ne contient (presque) qu'un ou des montants. */
function amountOnly(row: ReceiptRow): boolean {
  const ms = money(row);
  if (ms.length === 0) return false;
  let rest = row.key;
  for (const a of row.amounts)
    rest =
      rest.slice(0, a.start) + " ".repeat(a.end - a.start) + rest.slice(a.end);
  rest = rest.replace(/EUR|€|TTC|[^A-Z]/g, "");
  return rest.length <= 3;
}

function findTotalCandidates(
  rows: ReceiptRow[],
  vatTableTtc: (row: ReceiptRow) => number | undefined,
): TotalCandidate[] {
  const out: TotalCandidate[] = [];
  for (const row of rows) {
    const key = row.key;
    const negs = spans(NOT_TOTAL, key);
    const mon = money(row).filter((a) => a.value > 0 && a.value < MAX_AMOUNT);
    for (const [re, weight] of TOTAL_KW) {
      for (const kw of spans(re, key)) {
        if (negs.some((n) => n.start < kw.end && n.end > kw.start)) continue;
        // « TOTAL HT », « MONTANT TVA »…
        if (negs.some((n) => n.start >= kw.end && n.start <= kw.end + 3))
          continue;
        const after = mon.filter((a) => a.start >= kw.end);
        if (after.length > 0) {
          const first = after[0];
          if (negs.some((n) => n.start >= kw.end && n.end <= first.start))
            continue;
          let value = first.value;
          // ligne de tableau « TOTAL 47,34 8,56 55,90 »
          if (
            after.length >= 2 &&
            !negs.some(
              (n) =>
                n.start >= kw.end && n.start < after[after.length - 1].start,
            )
          ) {
            value = vatTableTtc(row) ?? after[after.length - 1].value;
          }
          out.push({ value, weight, row: row.index });
          continue;
        }
        if (mon.some((a) => a.start < kw.start)) continue; // montant avant le mot-clé : pas fiable
        // montant sur la ligne suivante (« TOTAL TTC » puis « 45,90 » en dessous)
        for (
          let j = row.index + 1;
          j <= row.index + 2 && j < rows.length;
          j++
        ) {
          const next = rows[j];
          if (!amountOnly(next)) {
            if (next.key.replace(/[^A-Z0-9]/g, "").length > 3) break;
            continue;
          }
          const nm = money(next).filter(
            (a) => a.value > 0 && a.value < MAX_AMOUNT,
          );
          if (nm.length === 0) break;
          let pick: AmountMatch = nm[nm.length - 1];
          const kwSeg = row.segments.find(
            (s) => kw.start >= s.start && kw.start < s.end,
          );
          if (nm.length > 1 && kwSeg?.cx !== undefined) {
            // colonne la plus proche (coordonnées)
            let best = Infinity;
            for (const a of nm) {
              const seg = next.segments.find(
                (s) => a.start >= s.start && a.start < s.end,
              );
              if (seg?.cx === undefined) continue;
              const d = Math.abs(seg.cx - kwSeg.cx);
              if (d < best) {
                best = d;
                pick = a;
              }
            }
          } else if (nm.length > 1) {
            // même rang que le mot-clé parmi les intitulés de colonnes
            const labels = spans(COL_RE, key);
            const idx = labels.findIndex(
              (l) => l.start <= kw.start + 2 && l.end >= kw.end - 2,
            );
            if (labels.length === nm.length && idx >= 0) pick = nm[idx];
          }
          out.push({ value: pick.value, weight: weight - 1, row: row.index });
          break;
        }
      }
    }
  }
  return out;
}

interface TotalResult {
  value?: number;
  certain: boolean;
}

function findTotal(rows: ReceiptRow[], vat: VatResult): TotalResult {
  let header: { labels: ColLabel[]; row: number } | null = null;
  const headerAt = new Map<number, ColLabel[]>();
  for (const row of rows) {
    const h = tableHeader(row);
    if (h) header = { labels: h, row: row.index };
    else if (header && row.index - header.row <= 6)
      headerAt.set(row.index, header.labels);
  }
  const vatTableTtc = (row: ReceiptRow) => {
    const labels = headerAt.get(row.index);
    if (!labels) return undefined;
    return mapColumns(labels, money(row))?.ttc;
  };

  const cands = findTotalCandidates(rows, vatTableTtc);
  if (cands.length > 0) {
    const groups = new Map<
      number,
      { value: number; weight: number; count: number; lastRow: number }
    >();
    for (const c of cands) {
      const k = Math.round(c.value * 100);
      const g = groups.get(k);
      if (g) {
        g.weight = Math.max(g.weight, c.weight);
        if (c.row !== g.lastRow) g.count++;
        g.lastRow = Math.max(g.lastRow, c.row);
      } else
        groups.set(k, {
          value: c.value,
          weight: c.weight,
          count: 1,
          lastRow: c.row,
        });
    }
    let best: { value: number; score: number } | undefined;
    for (const g of groups.values()) {
      let score = g.weight + Math.min(g.count - 1, 2) * 1.5;
      if (
        vat.totalHT !== undefined &&
        vat.montantTVA !== undefined &&
        near(vat.totalHT + vat.montantTVA, g.value)
      )
        score += 3;
      if (
        !best ||
        score > best.score ||
        (score === best.score && g.value > best.value)
      )
        best = { value: g.value, score };
    }
    if (best) return { value: best.value, certain: true };
  }

  // Repli : plus grand montant plausible, de préférence dans le bas du ticket
  const pool: { value: number; row: number }[] = [];
  for (const row of rows) {
    if (NOT_TOTAL.test(row.key) || ROW_NOT_AMOUNT.test(row.key)) continue;
    for (const a of money(row))
      if (a.value > 0 && a.value < MAX_AMOUNT)
        pool.push({ value: a.value, row: row.index });
  }
  if (pool.length === 0) return { certain: false };
  const lower = pool.filter((p) => p.row >= Math.floor(rows.length / 3));
  const use = lower.length ? lower : pool;
  return { value: Math.max(...use.map((p) => p.value)), certain: false };
}

/* ------------------------------------------------------------------ */
/* Date                                                                */
/* ------------------------------------------------------------------ */

const DATE_GOOD =
  /\bDATE\b|\bLE\b|\bDU\b|FACTURE|TICKET|EMIS|VENTE|TRANSACTION|ACHAT/;
const DATE_BAD =
  /GARANTIE|ECHEANCE|ECHU|VALABLE|VALIDITE|JUSQU|EXPIR|RETOUR|LIMITE|NAISSANCE|AVANT\s*LE|\bDLC\b|DLUO|CONSOMMER|LIVRAISON|COMMANDE|REGLEMENT\s*AU|PAIEMENT\s*AU|OFFRE|PROMO|DU\s+\S+\s+AU\b|PERIODE/;
const TIME_RE = /\b\d{1,2}\s?[:H]\s?\d{2}\b/;

interface DateResult {
  iso?: string;
  ignoredFuture?: string;
  several: boolean;
}

function findDate(rows: ReceiptRow[], todayIso: string): DateResult {
  const cands = new Map<
    string,
    { score: number; count: number; first: number }
  >();
  let ignoredFuture: string | undefined;
  for (const row of rows) {
    const dates = findDates(row.text);
    if (dates.length === 0) continue;
    const upper = fixOcrDigits(normUpper(row.text));
    for (const d of dates) {
      if (d.iso < "2000-01-01") continue;
      let score = 0;
      if (DATE_BAD.test(row.key)) score -= 5;
      if (DATE_GOOD.test(row.key)) score += 2;
      if (TIME_RE.test(upper.slice(0, d.start) + " " + upper.slice(d.end)))
        score += 2;
      if (d.iso > todayIso) {
        if (score > -5 && !ignoredFuture) ignoredFuture = d.iso;
        continue;
      }
      const c = cands.get(d.iso);
      if (c) {
        c.count++;
        c.score = Math.max(c.score, score);
      } else cands.set(d.iso, { score, count: 1, first: row.index });
    }
  }
  let best:
    | { iso: string; score: number; count: number; first: number }
    | undefined;
  for (const [iso, c] of cands) {
    if (c.score <= -5) continue;
    if (
      !best ||
      c.score > best.score ||
      (c.score === best.score && c.count > best.count) ||
      (c.score === best.score && c.count === best.count && c.first < best.first)
    ) {
      best = { iso, ...c };
    }
  }
  const plausible = [...cands.values()].filter((c) => c.score > -5).length;
  return {
    iso: best?.iso,
    ignoredFuture: best ? undefined : ignoredFuture,
    several: plausible > 1,
  };
}

/* ------------------------------------------------------------------ */
/* Fournisseur                                                         */
/* ------------------------------------------------------------------ */

const HEADER_ROWS = 6;
/** lignes où une enseigne courte et ambiguë (« TOTAL », « BP ») est acceptée */
const BRAND_ROWS = 3;
const TOP_ROWS = 8;

const wordRegex = (alias: string) =>
  new RegExp(
    `(^|[^A-Z0-9])${alias
      .split(/[^A-Z0-9]+/)
      .filter(Boolean)
      .join("[\\s.\\-']*")}($|[^A-Z0-9])`,
  );

interface CompiledAlias {
  supplier: SupplierDef;
  compactAlias: string;
  re?: RegExp;
  headerOnly: boolean;
}

const COMPILED: CompiledAlias[] = SUPPLIERS.flatMap((s) => [
  ...s.aliases.map((a) => {
    const c = compact(a);
    return {
      supplier: s,
      compactAlias: c,
      re: c.length < 7 ? wordRegex(a) : undefined,
      headerOnly: false,
    };
  }),
  ...(s.headerOnly ?? []).map((a) => ({
    supplier: s,
    compactAlias: compact(a),
    re: wordRegex(a),
    headerOnly: true,
  })),
]);

export interface SupplierMatch {
  name: string;
  category?: ExpenseCategory;
  known: boolean;
}

/** Enseigne connue (recherche approchée) ou, à défaut, la ligne en capitales de l'en-tête. */
export function detectSupplier(rows: ReceiptRow[]): SupplierMatch | undefined {
  let best: { s: SupplierDef; score: number } | undefined;
  for (const row of rows) {
    const comp = compact(row.key);
    if (!comp) continue;
    const top = row.index < TOP_ROWS;
    for (const a of COMPILED) {
      let dist: number;
      if (a.re) {
        if (a.headerOnly) {
          if (row.index >= BRAND_ROWS) continue;
          const guard = a.supplier.headerGuard;
          if (
            guard &&
            !guard({ key: row.key, hasAmount: money(row).length > 0 })
          )
            continue;
        }
        if (!a.re.test(row.key)) continue;
        dist = 0;
      } else {
        const allowed = a.compactAlias.length >= 10 ? 2 : 1;
        dist = approxSubstringDistance(a.compactAlias, comp);
        if (dist > allowed) continue;
      }
      const score = (top ? 0 : 5) + dist * 2 + row.index * 0.05;
      if (!best || score < best.score) best = { s: a.supplier, score };
    }
  }
  if (best)
    return { name: best.s.name, category: best.s.category, known: true };

  const guess = headerGuess(rows);
  return guess ? { name: guess, known: false } : undefined;
}

const NOT_NAME =
  /\b\d{5}\b|\b(RUE|AVENUE|AV|BD|BLD|BOULEVARD|CHEMIN|CHE|ROUTE|RTE|ALLEE|IMPASSE|IMP|PLACE|PL|QUAI|COURS|ZA|ZI|ZAC|ZONE|CEDEX|CS|LOT|LOTISSEMENT|PARC|CENTRE\s*COMMERCIAL|CC|RN|RD|LIEU[\s-]*DIT)\b|\bTEL\b|\bFAX\b|PHONE|SIRET|SIREN|\bRCS\b|\bAPE\b|\bNAF\b|T\.?V\.?A|INTRA|CAPITAL|WWW|HTTP|@|\.FR\b|\.COM\b|TICKET|FACTURE|CAISSE|MERCI|CLIENT|CARTE|DUPLICATA|HORAIRES|OUVERT|\bDATE\b|VENDEUR|\bHOTE(SSE)?\b|\bTABLE\b|COUVERTS?|\bN\s*°|\bNO\b|EXEMPLAIRE|BON\s*DE|COMMANDE|DEVIS|SERVEUR|CAISSIER|OPERATEUR|MAGASIN\s*N/;

function headerGuess(rows: ReceiptRow[]): string | undefined {
  const cands: { name: string; h: number; i: number }[] = [];
  for (const row of rows.slice(0, HEADER_ROWS)) {
    let text = row.text.trim();
    let key = row.key.trim();
    const welcome = /BIENVENUE\s*(CHEZ|A|AU|DANS)?\s+/.exec(key);
    if (welcome) {
      text = text.slice(welcome.index + welcome[0].length).trim();
      key = key.slice(welcome.index + welcome[0].length).trim();
    }
    if (
      !text ||
      NOT_NAME.test(key) ||
      row.amounts.length > 0 ||
      findDates(text).length > 0
    )
      continue;
    const letters = (text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;
    const nonSpace = text.replace(/\s/g, "").length;
    const upper = (text.match(/[A-ZÀ-Þ]/g) ?? []).length;
    if (letters < 3 || letters / nonSpace < 0.6 || upper / letters < 0.7)
      continue;
    const name = titleCase(
      text
        .replace(/[*=_~#]+/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
    if (name.length < 3) continue;
    cands.push({ name, h: row.h ?? 0, i: row.index });
  }
  if (cands.length === 0) return undefined;
  // la plus grande (police la plus haute), sinon la première
  cands.sort((a, b) => b.h - a.h || a.i - b.i);
  return cands[0].name;
}

/* ------------------------------------------------------------------ */
/* Catégorie                                                           */
/* ------------------------------------------------------------------ */

const CATEGORY_KW: Record<
  Exclude<ExpenseCategory, "autre">,
  [RegExp, number][]
> = {
  carburant: [
    [
      /GAZOLE|GASOIL|GAS\s?OIL|DIESEL|\bSP\s?-?\s?9[58]\b|SANS\s*PLOMB|\bE\s?-?\s?(10|85)\b|SUPER\s*ETHANOL|CARBURANT|ADBLUE|\bGPL\b/g,
      3,
    ],
    [
      /\bPOMPE\b|\bSTATION\b|\bLITRES?\b|\bVOLUME\b|PRIX\s*(AU\s*)?LITRE|€\s*\/\s*L\b/g,
      1,
    ],
  ],
  peage_parking: [
    [/PEAGE|AUTOROUTE|PARKING|STATIONNEMENT|HORODATEUR/g, 3],
    [
      /\bCLASSE\s*[1-5]\b|\bGARE\b|\bBARRIERE\b|\bTRAJET\b|\bSORTIE\b|\bENTREE\b|\bDUREE\b/g,
      1,
    ],
  ],
  repas: [
    [
      /RESTAURANT|\bMENU\b|SANDWICH|BRASSERIE|BOULANGERIE|PIZZ|BURGER|KEBAB|\bPLAT\b|\bPLATS\b|DEJEUNER|FORMULE|\bSNACK|TRAITEUR|\bCOUVERTS?\b/g,
      3,
    ],
    [
      /BOISSON|\bCAFE\b|EXPRESSO|ESPRESSO|\bEAU\b|COCA|SODA|\bJUS\b|DESSERT|SALADE|CROISSANT|VIENNOIS|\bPAIN\b|\bBIERE\b|\bTABLE\b|SUR\s*PLACE|A\s*EMPORTER|SERVEUR|QUICHE|PANINI|WRAP/g,
      2,
    ],
  ],
  outillage: [
    [
      /PERCEUSE|VISSEUSE|PERFORATEUR|MEULEUSE|\bSCIE\b|\bOUTILS?\b|OUTILLAGE|\bFORETS?\b|\bDISQUES?\b|\bLAMES?\b|TOURNEVIS|MARTEAU|\bPINCES?\b|\bEMBOUTS?\b|MALLETTE|\bBURIN|DECAPEUR|PONCEUSE|RABOT|\bNIVEAU\b|ESCABEAU|ECHELLE|CUTTER|SPATULE|TRUELLE|\bMETRE\b|\bSERRE[\s-]?JOINT|LOCATION/g,
      3,
    ],
    [/BATTERIE|CHARGEUR|COFFRET/g, 1],
  ],
  materiel: [
    [
      /QUINCAILLERIE|\bVIS\b|CHEVILLE|SERRURE|CYLINDRE|\bJOINTS?\b|SILICONE|\bBOIS\b|PLATRE|\bCOLLE\b|MASTIC|ENDUIT|CIMENT|MORTIER|PEINTURE|RACCORD|\bCUIVRE\b|\bPVC\b|\bCABLE\b|\bGAINE\b|INTERRUPTEUR|\bPRISE\b|AMPOULE|CHARNIERE|POIGNEE|BEQUILLE|\bGACHE\b|VERROU|CADENAS|PANNEAU|\bPLAQUE\b|\bBA\s?13\b|ISOLANT|LAINE\s*DE|SABLE|PARPAING|TASSEAU|CONTREPLAQUE|\bMDF\b|ROBINET|SIPHON|FLEXIBLE|MOUSSE\s*PU|ADHESIF|CORNIERE|PLINTHE|CARRELAGE|\bTUBE\b|BOULON|ECROU|RONDELLE|POINTES|AGRAFES|TEFLON|FERME[\s-]?PORTE|PAUMELLE|CREMONE/g,
      2,
    ],
  ],
};

const CATEGORY_ORDER: Exclude<ExpenseCategory, "autre">[] = [
  "carburant",
  "peage_parking",
  "repas",
  "outillage",
  "materiel",
];

/** Catégorie de la dépense d'après les mots du ticket et l'enseigne. */
export function detectCategory(
  text: string,
  supplierCategory?: ExpenseCategory,
): ExpenseCategory {
  const key = toKey(text);
  const scores: Record<string, number> = {};
  for (const cat of CATEGORY_ORDER) {
    let s = 0;
    for (const [re, w] of CATEGORY_KW[cat])
      s += (key.match(re) ?? []).length * w;
    scores[cat] = s;
  }
  if (supplierCategory && supplierCategory !== "autre")
    scores[supplierCategory] = (scores[supplierCategory] ?? 0) + 2;
  let best: ExpenseCategory = "autre";
  let bestScore = 0;
  for (const cat of CATEGORY_ORDER) {
    if (scores[cat] > bestScore) {
      best = cat;
      bestScore = scores[cat];
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Point d'entrée                                                      */
/* ------------------------------------------------------------------ */

const fmtDate = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const fmtEur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;

function todayIsoOf(today: Date | string | undefined): string {
  if (typeof today === "string" && /^\d{4}-\d{2}-\d{2}/.test(today))
    return today.slice(0, 10);
  if (today instanceof Date && !Number.isNaN(today.getTime()))
    return isoOf(today);
  return isoOf(new Date());
}

/**
 * Lit un ticket de caisse / une facture à partir du texte OCR.
 *
 * @param input `OcrResult` de services/ocr.ts (lignes avec coordonnées) ou texte brut
 * @param options `today` : date du jour (tests) — les dates postérieures sont écartées
 */
export function parseReceipt(
  input: ReceiptOcrInput | string,
  options: ParseReceiptOptions = {},
): ExtractedReceipt {
  const rows = buildRows(input ?? "");
  const warnings: string[] = [];
  if (rows.length === 0) {
    return {
      confidence: 0,
      categorie: "autre",
      warnings: [
        "Aucun texte lu sur la photo : reprendre la photo (ticket à plat, bien éclairé) ou saisir à la main.",
      ],
    };
  }
  const todayIso = todayIsoOf(options.today);
  const result: ExtractedReceipt = {};

  // TVA d'abord (sert au contrôle du total)
  const vat = findVat(rows);

  // Montant TTC
  const total = findTotal(rows, vat);
  let score = 0;
  if (total.value !== undefined) {
    result.montantTTC = total.value;
    if (total.certain) score += 1;
    else {
      score += 0.5;
      warnings.push(
        `Montant total non trouvé clairement : ${fmtEur(total.value)} (plus grand montant du ticket) retenu, à vérifier.`,
      );
    }
  } else {
    warnings.push("Montant total non trouvé : à saisir.");
  }

  // TVA (contrôle de cohérence)
  if (vat.montantTVA !== undefined) {
    const ttc = result.montantTTC;
    const maxRate = vat.rates.length ? Math.max(...vat.rates) : 20;
    if (
      ttc !== undefined &&
      (vat.montantTVA >= ttc ||
        vat.montantTVA > (ttc * maxRate) / (100 + maxRate) + 0.05)
    ) {
      warnings.push(
        `TVA lue (${fmtEur(vat.montantTVA)}) incohérente avec le total : ignorée.`,
      );
    } else {
      result.montantTVA = vat.montantTVA;
      if (vat.tauxTVA !== undefined) result.tauxTVA = vat.tauxTVA;
      if (vat.rates.length > 1) {
        const list = vat.rates
          .map((r) => `${String(r).replace(".", ",")} %`)
          .join(", ");
        warnings.push(
          `Plusieurs taux de TVA (${list}) : montants de TVA additionnés, taux non renseigné.`,
        );
      }
    }
  }

  // Date
  const date = findDate(rows, todayIso);
  if (date.iso) {
    result.date = date.iso;
    score += 1;
    if (date.several)
      warnings.push(
        `Plusieurs dates sur le ticket : vérifier la date retenue (${fmtDate(date.iso)}).`,
      );
    if (
      date.iso <
      String(Number(todayIso.slice(0, 4)) - 1) + todayIso.slice(4)
    ) {
      warnings.push(
        `Date de plus d'un an (${fmtDate(date.iso)}) : à vérifier.`,
      );
    }
  } else if (date.ignoredFuture) {
    warnings.push(
      `Date du ticket non trouvée (${fmtDate(date.ignoredFuture)} est dans le futur, ignorée) : à saisir.`,
    );
  } else {
    warnings.push("Date du ticket non trouvée : à saisir.");
  }

  // Fournisseur
  const supplier = detectSupplier(rows);
  if (supplier) {
    result.fournisseur = supplier.name;
    if (supplier.known) score += 1;
    else {
      score += 0.75;
      warnings.push(
        `Fournisseur deviné d'après l'en-tête (« ${supplier.name} ») : à vérifier.`,
      );
    }
  } else {
    warnings.push("Fournisseur non reconnu : à saisir.");
  }

  // Catégorie
  result.categorie = detectCategory(
    rows.map((r) => r.text).join("\n"),
    supplier?.category,
  );
  if (result.categorie === "autre")
    warnings.push(
      "Catégorie non déterminée : « Autre » par défaut, à vérifier.",
    );

  result.confidence = Math.round((score / 3) * 100) / 100;
  result.warnings = warnings;
  return result;
}

export default parseReceipt;
