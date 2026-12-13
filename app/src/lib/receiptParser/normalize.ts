/**
 * Outils de normalisation du texte OCR des tickets de caisse (sans IA, sans dépendance).
 *
 * Toutes les fonctions de transformation de texte conservent la LONGUEUR de la chaîne
 * (remplacement caractère par caractère), pour que les positions trouvées dans le texte
 * normalisé (mots-clés) correspondent aux positions dans le texte d'origine (montants).
 *
 * Pas de lookbehind ni de groupes nommés dans les RegExp (compatibilité Hermes).
 */

const isDigit = (c: string | undefined): boolean =>
  c !== undefined && c >= "0" && c <= "9";
const isLetter = (c: string | undefined): boolean =>
  c !== undefined && /[A-Za-zÀ-ÿ]/.test(c);

/** Retire l'accent d'un caractère, en gardant toujours exactement 1 caractère. */
function baseChar(c: string): string {
  if (c === "œ" || c === "Œ") return "O";
  if (c === "æ" || c === "Æ") return "A";
  if (c === "ß") return "S";
  if (c === "’" || c === "‘" || c === "`" || c === "´") return "'";
  if (c === " " || c === "\t") return " ";
  const d = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return d.length === 1 ? d : c;
}

/** Majuscules sans accents, même longueur que l'entrée. */
export function normUpper(s: string): string {
  let out = "";
  for (const c of s) {
    // les caractères hors BMP (emoji…) comptent pour 2 unités : on garde la longueur
    if (c.length !== 1) {
      out += " ".repeat(c.length);
      continue;
    }
    const b = baseChar(c);
    const u = b.toUpperCase();
    out += u.length === 1 ? u : b;
  }
  return out;
}

const DIGIT_TO_LETTER: Record<string, string> = {
  "0": "O",
  "1": "I",
  "5": "S",
  "8": "B",
};

/**
 * Texte « clé » pour la recherche de mots-clés : majuscules sans accents, et correction
 * des confusions OCR chiffre/lettre À L'INTÉRIEUR des mots (« T0TAL » -> « TOTAL »,
 * « LER0Y MERL1N » -> « LEROY MERLIN »). Les montants (« 45,90 ») ne sont pas touchés.
 * Même longueur que l'entrée.
 */
export function toKey(s: string): string {
  const u = normUpper(s).replace(/\|/g, "I");
  const chars = u.split("");
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const repl = DIGIT_TO_LETTER[c];
    if (!repl) continue;
    // seulement les chiffres isolés (pas dans un nombre)
    if (isDigit(u[i - 1]) || isDigit(u[i + 1])) continue;
    const prevL = isLetter(u[i - 1]);
    const nextL = isLetter(u[i + 1]);
    const ok =
      (prevL && nextL) ||
      (prevL && isLetter(u[i - 2]) && !/[A-Z0-9]/.test(u[i + 1] ?? "")) ||
      (nextL && isLetter(u[i + 2]) && !/[A-Z0-9]/.test(u[i - 1] ?? ""));
    if (ok) chars[i] = repl;
  }
  return chars.join("");
}

/**
 * Corrige les confusions lettre/chiffre DANS les nombres (« 4O,9O » -> « 40,90 »,
 * « 12/12/2O26 » -> « 12/12/2026 »). Même longueur que l'entrée.
 */
export function fixOcrDigits(s: string): string {
  const chars = s.split("");
  const isSep = (c: string | undefined) =>
    c === "," || c === "." || c === "/" || c === "-";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    let target: string | null = null;
    if (c === "O" || c === "o" || c === "D") target = "0";
    else if (c === "l" || c === "I" || c === "|") target = "1";
    if (!target) continue;
    const prev = chars[i - 1];
    const next = chars[i + 1];
    const prevIsNum = isDigit(prev) || (isSep(prev) && isDigit(chars[i - 2]));
    const nextIsNum = isDigit(next) || (isSep(next) && isDigit(chars[i + 2]));
    if (c === "D") {
      // « D » seulement entre deux chiffres (« 1D,50 » est trop ambigu)
      if (isDigit(prev) && isDigit(next)) chars[i] = target;
      continue;
    }
    if (target === "1") {
      // « l » / « I » seulement au milieu d'un nombre (« 1l,50 » ; pas « 5l » = 5 litres)
      if (prevIsNum && nextIsNum) chars[i] = target;
      continue;
    }
    if (
      prevIsNum &&
      (nextIsNum ||
        next === undefined ||
        !isLetter(next) ||
        next === "O" ||
        next === "o")
    )
      chars[i] = target;
    else if (nextIsNum && !isLetter(prev) && target === "0" && isSep(next))
      chars[i] = target;
    else if (isDigit(prev) && isDigit(next)) chars[i] = target;
  }
  return chars.join("");
}

export type AmountKind = "money" | "percent" | "unitPrice" | "quantity";

export interface AmountMatch {
  value: number;
  start: number;
  end: number;
  kind: AmountKind;
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;

const AMOUNT_RE = /(\d{1,3}(?:[  .']\d{3})+|\d+) ?[,.] ?(\d{2})(?!\d)/g;
const INT_EURO_RE = /(\d{1,5}) ?(?:€|EUR(?![A-Z]))/g;

function classify(text: string, start: number, end: number): AmountKind {
  const after = text.slice(end, end + 14).toUpperCase();
  const before = text.slice(Math.max(0, start - 12), start).toUpperCase();
  if (/^\s*%/.test(after)) return "percent";
  if (/^\s*(€|EUR|E)?\s*\/\s*(L|LT|LITRE|KG|M|M2|U|UN|PCE)\b/.test(after))
    return "unitPrice";
  if (/^\s*(L|LT|LTR|LITRES?|KG|G|M2|M3|ML|M)\b/.test(after)) return "quantity";
  if (/[X×*@]\s*$/.test(before)) return "unitPrice";
  if (/PRIX\s*(\/|AU|PAR)?\s*(L|LITRE)\s*:?\s*$/.test(before))
    return "unitPrice";
  if (/P\.?U\.?\s*:?\s*$/.test(before)) return "unitPrice";
  return "money";
}

/**
 * Trouve tous les nombres décimaux à 2 décimales (format français ou anglais) d'une ligne :
 * « 45,90 », « 45.90 », « 45,90 € », « EUR 45,90 », « 1 234,56 », « 1.234,56 », « -3,00 »,
 * ainsi que les entiers suivis de « € » / « EUR » (« 45 € »).
 * Ignore les morceaux de dates (« 12.12.26 ») et de numéros (« 04.93.12.34.56 »).
 */
export function findAmounts(raw: string): AmountMatch[] {
  const text = fixOcrDigits(raw);
  const out: AmountMatch[] = [];
  AMOUNT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AMOUNT_RE.exec(text))) {
    const start = m.index;
    const end = start + m[0].length;
    const prev = text[start - 1];
    const next = text[end];
    const rejected =
      isDigit(prev) ||
      prev === "," ||
      prev === "." ||
      prev === "/" ||
      ((next === "." || next === "," || next === "/") &&
        isDigit(text[end + 1])) ||
      next === ":" ||
      next === "/";
    if (rejected) {
      AMOUNT_RE.lastIndex = start + 1;
      continue;
    }
    const intPart = m[1].replace(/[  .']/g, "");
    let value = Number(`${intPart}.${m[2]}`);
    if (!Number.isFinite(value)) continue;
    // signe moins (« -3,00 », « - 3,00 »)
    let s = start;
    if (text[start - 1] === "-") s = start - 1;
    else if (
      text[start - 1] === " " &&
      text[start - 2] === "-" &&
      !isDigit(text[start - 3])
    )
      s = start - 2;
    if (s !== start) value = -value;
    out.push({
      value: round2(value),
      start: s,
      end,
      kind: classify(text, start, end),
    });
  }
  INT_EURO_RE.lastIndex = 0;
  while ((m = INT_EURO_RE.exec(text))) {
    const start = m.index;
    const end = start + m[1].length;
    const prev = text[start - 1];
    if (isDigit(prev) || prev === "," || prev === "." || prev === "/") continue;
    if (out.some((a) => start < a.end && end > a.start)) continue;
    out.push({
      value: Number(m[1]),
      start,
      end,
      kind: classify(text, start, end),
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

export interface RateMatch {
  value: number;
  start: number;
  end: number;
}

/** Pourcentages d'une ligne : « 20% », « 20,00 % », « 5,5% », « 2.10% ». */
export function findPercents(raw: string): RateMatch[] {
  const text = fixOcrDigits(raw);
  const re = /(\d{1,2})(?:[,.](\d{1,2}))? ?%/g;
  const out: RateMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const prev = text[m.index - 1];
    if (isDigit(prev) || prev === "," || prev === ".") continue;
    out.push({
      value: Number(`${m[1]}.${m[2] ?? "0"}`),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

export interface DateMatch {
  iso: string;
  start: number;
  end: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Construit une date ISO si elle existe vraiment (31/02 refusé). */
export function makeIsoDate(
  day: number,
  month: number,
  year: number,
): string | undefined {
  if (year < 100) year += 2000;
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1)
    return undefined;
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > dim) return undefined;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

const MONTHS: [RegExp, number][] = [
  [/^JANV?/, 1],
  [/^F[EÉ]V/, 2],
  [/^MARS?/, 3],
  [/^AVR/, 4],
  [/^MAI/, 5],
  [/^JUIN/, 6],
  [/^JUIL/, 7],
  [/^AO[UÛ]/, 8],
  [/^SEPT?/, 9],
  [/^OCT/, 10],
  [/^NOV/, 11],
  [/^D[EÉ]C/, 12],
];

const NUM_DATE_RE =
  /(\d{1,2}) ?[/.\-] ?(\d{1,2}) ?[/.\-] ?(\d{4}|\d{2})(?!\d)/g;
const ISO_DATE_RE = /(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
const TEXT_DATE_RE =
  /(\d{1,2})(?:ER)? ?(JANVIER|JANV|JAN|FEVRIER|FEVR|FEV|MARS|MAR|AVRIL|AVR|MAI|JUIN|JUILLET|JUIL|AOUT|SEPTEMBRE|SEPT|SEP|OCTOBRE|OCT|NOVEMBRE|NOV|DECEMBRE|DEC)\.? ?(\d{4}|\d{2})(?!\d)/g;

/**
 * Trouve les dates d'une ligne : jj/mm/aaaa, jj/mm/aa, jj-mm-aaaa, jj.mm.aa, aaaa-mm-jj,
 * « 12 déc. 2026 », « 1er janvier 2027 ». Renvoie des dates ISO valides uniquement.
 */
export function findDates(raw: string): DateMatch[] {
  const text = fixOcrDigits(normUpper(raw));
  const out: DateMatch[] = [];
  let m: RegExpExecArray | null;
  ISO_DATE_RE.lastIndex = 0;
  while ((m = ISO_DATE_RE.exec(text))) {
    if (isDigit(text[m.index - 1])) continue;
    const iso = makeIsoDate(Number(m[3]), Number(m[2]), Number(m[1]));
    if (iso) out.push({ iso, start: m.index, end: m.index + m[0].length });
  }
  NUM_DATE_RE.lastIndex = 0;
  while ((m = NUM_DATE_RE.exec(text))) {
    const start = m.index;
    const end = start + m[0].length;
    if (
      isDigit(text[start - 1]) ||
      out.some((d) => start < d.end && end > d.start)
    ) {
      NUM_DATE_RE.lastIndex = start + 1;
      continue;
    }
    // « 12.50 » suivi d'un autre « .xx » : déjà filtré par le motif à 3 parties
    const iso = makeIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) out.push({ iso, start, end });
    else NUM_DATE_RE.lastIndex = start + 1;
  }
  TEXT_DATE_RE.lastIndex = 0;
  while ((m = TEXT_DATE_RE.exec(text))) {
    if (isDigit(text[m.index - 1])) continue;
    const word = m[2];
    const month = MONTHS.find(([re]) => re.test(word))?.[1];
    if (!month) continue;
    const iso = makeIsoDate(Number(m[1]), month, Number(m[3]));
    if (iso) out.push({ iso, start: m.index, end: m.index + m[0].length });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Date locale du jour en ISO (yyyy-mm-dd). */
export function isoOf(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/* ------------------------------------------------------------------ */
/* Texte                                                               */
/* ------------------------------------------------------------------ */

const KEEP_UPPER = new Set([
  "SARL",
  "SAS",
  "SASU",
  "EURL",
  "SA",
  "SNC",
  "SCI",
  "EI",
  "BP",
  "ZI",
  "ZA",
]);
const SMALL_WORDS = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "et",
  "en",
  "au",
  "aux",
  "a",
  "à",
  "sur",
]);

/** « QUINCAILLERIE DU PORT SARL » -> « Quincaillerie du Port SARL » */
export function titleCase(s: string): string {
  const words = s.trim().replace(/\s+/g, " ").split(" ");
  return words
    .map((w, i) => {
      if (KEEP_UPPER.has(w.toUpperCase().replace(/\./g, "")))
        return w.toUpperCase();
      const lower = w.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      // « d'artisan » -> « d'Artisan », « jean-marc » -> « Jean-Marc »
      return lower.replace(
        /(^|[-'’.])([a-zà-ÿ])/g,
        (_x, sep: string, ch: string) => sep + ch.toUpperCase(),
      );
    })
    .join(" ");
}

/** Lettres et chiffres seulement (pour la comparaison approchée des enseignes). */
export const compact = (key: string): string => key.replace(/[^A-Z0-9]/g, "");

/**
 * Distance d'édition minimale entre `pattern` et n'importe quelle sous-chaîne de `text`
 * (recherche approchée de Sellers). 0 = présent tel quel.
 */
export function approxSubstringDistance(pattern: string, text: string): number {
  const m = pattern.length;
  if (m === 0) return 0;
  if (text.length === 0) return m;
  let prev = new Array<number>(m + 1);
  let cur = new Array<number>(m + 1);
  for (let i = 0; i <= m; i++) prev[i] = i;
  let best = prev[m];
  for (let j = 1; j <= text.length; j++) {
    cur[0] = 0;
    const tc = text[j - 1];
    for (let i = 1; i <= m; i++) {
      const cost = pattern[i - 1] === tc ? 0 : 1;
      cur[i] = Math.min(prev[i - 1] + cost, prev[i] + 1, cur[i - 1] + 1);
    }
    if (cur[m] < best) best = cur[m];
    const t = prev;
    prev = cur;
    cur = t;
  }
  return best;
}
