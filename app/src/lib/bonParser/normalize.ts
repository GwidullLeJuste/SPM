/**
 * Utilitaires de normalisation tolérants aux erreurs d'OCR (pur TypeScript).
 */

/** Majuscules, sans accents, apostrophes et espaces normalisés. */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .toUpperCase()
    .trim();
}

/** Distance d'édition (Levenshtein). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

export interface FuzzyMatch {
  /** Index de début dans la chaîne normalisée */
  start: number;
  /** Index de fin (exclu) dans la chaîne normalisée */
  end: number;
  /** Nombre d'erreurs */
  errors: number;
}

/** Nombre d'erreurs tolérées pour un libellé de cette longueur. */
export function defaultTolerance(label: string): number {
  const n = label.replace(/\s/g, "").length;
  if (n <= 3) return 0;
  if (n <= 6) return 1;
  if (n <= 11) return 2;
  return 3;
}

/**
 * Recherche approximative d'un libellé (déjà normalisé ou non) dans un texte.
 * Le libellé doit commencer en début de mot. Renvoie la meilleure position.
 */
export function fuzzyFind(
  text: string,
  label: string,
  maxErrors?: number,
): FuzzyMatch | null {
  const hay = norm(text);
  const needle = norm(label);
  if (!needle) return null;
  const exact = findWordStart(hay, needle);
  if (exact >= 0)
    return { start: exact, end: exact + needle.length, errors: 0 };
  const tol = maxErrors ?? defaultTolerance(needle);
  if (tol <= 0) return null;
  const compactNeedle = needle.replace(/\s/g, "");
  let best: FuzzyMatch | null = null;
  for (let i = 0; i < hay.length; i++) {
    if (i > 0 && /[A-Z0-9]/.test(hay[i - 1])) continue; // début de mot uniquement
    if (!/[A-Z0-9]/.test(hay[i])) continue;
    // Le premier caractère doit correspondre (réduit fortement les faux positifs)
    if (hay[i] !== needle[0] && tol < 2) continue;
    for (let len = needle.length - tol; len <= needle.length + tol; len++) {
      if (len <= 0 || i + len > hay.length) continue;
      const cand = hay.slice(i, i + len);
      // la fin du candidat doit être en fin de mot
      if (
        i + len < hay.length &&
        /[A-Z0-9]/.test(hay[i + len]) &&
        /[A-Z0-9]/.test(hay[i + len - 1])
      )
        continue;
      const d = Math.min(
        levenshtein(cand, needle),
        levenshtein(cand.replace(/\s/g, ""), compactNeedle),
      );
      if (d <= tol && (!best || d < best.errors)) {
        best = { start: i, end: i + len, errors: d };
        if (d === 0) return best;
      }
    }
  }
  return best;
}

function findWordStart(hay: string, needle: string): number {
  let from = 0;
  for (;;) {
    const idx = hay.indexOf(needle, from);
    if (idx < 0) return -1;
    if (idx === 0 || !/[A-Z0-9]/.test(hay[idx - 1])) return idx;
    from = idx + 1;
  }
}

/**
 * Comme fuzzyFind mais renvoie aussi le texte d'origine situé après le libellé.
 * Les index de `norm()` correspondent à ceux du texte d'origine tant qu'on
 * travaille sur une chaîne déjà débarrassée des espaces multiples : on
 * recalcule donc sur la version "simple" du texte d'origine.
 */
export function afterLabel(
  text: string,
  label: string | string[],
  maxErrors?: number,
): string | null {
  const simple = simplifySpaces(text);
  const labels = Array.isArray(label) ? label : [label];
  for (const l of labels) {
    const m = fuzzyFind(simple, l, maxErrors);
    if (m)
      return simple
        .slice(m.end)
        .replace(/^[\s:.;,\-–=>]+/, "")
        .trim();
  }
  return null;
}

/** Espaces normalisés en conservant la casse et les accents (même longueur que norm()). */
export function simplifySpaces(s: string): string {
  // norm() supprime les diacritiques combinants : on fait de même ici (NFC → NFD → retrait)
  // pour garder des index alignés, puis on recompose sans perte de lettres de base.
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Téléphones                                                          */
/* ------------------------------------------------------------------ */

const DIGIT_LIKE: Record<string, string> = {
  "©": "0",
  O: "0",
  o: "0",
  D: "0",
  Q: "0",
  I: "1",
  l: "1",
  "|": "1",
  i: "1",
  Z: "2",
  S: "5",
  B: "8",
};

/** Formate 10 chiffres en "06 00 00 00 01". */
export function formatPhone(digits: string): string {
  return digits.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
}

/**
 * Trouve les numéros de téléphone français dans un texte.
 * Accepte "06.00.00.00.01", "0600000001", "06 00 00 00 01", "+33 6 00 00 00 01",
 * des groupes irréguliers ("060 000 00 01") et quelques confusions OCR (O/0, l/1).
 */
export function findPhones(text: string): string[] {
  const out: string[] = [];
  // séquences candidates : chiffres et confusions, séparées par espaces . - /
  const re =
    /(?:\+\s?33\s?\(?0?\)?\s?|[0©])[\dOoIl|SBZDQ©](?:[\s./\-]{0,2}[\dOoIl|SBZDQ©]){7,10}/g;
  for (const m of text.matchAll(re)) {
    let raw = m[0];
    const plus = /^\+\s?33/.test(raw);
    raw = raw.replace(/^\+\s?33\s?\(?0?\)?\s?/, plus ? "0" : "");
    const digits = raw
      .replace(/[OoIl|SBZDQ©]/g, (c) => DIGIT_LIKE[c] ?? c)
      .replace(/\D/g, "");
    // Combien de "vraies" lettres ont été corrigées ? Au plus 2.
    const letters = (raw.match(/[OoIl|SBZDQ]/g) ?? []).length;
    if (letters > 3) continue;
    if (digits.length < 10) continue;
    const d = digits.slice(0, 10);
    if (!/^0[1-9]/.test(d)) continue;
    // Un numéro de bon (ex : "2026 114317") ne commence pas par 0, ok.
    if (!out.includes(d)) out.push(d);
  }
  return out.map(formatPhone);
}

/** Normalise un numéro de téléphone isolé, ou null. */
export function normalizePhone(s: string): string | null {
  return findPhones(s)[0] ?? null;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function validDate(d: number, m: number, y: number): boolean {
  if (m < 1 || m > 12 || d < 1 || y < 2000 || y > 2100) return false;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= days;
}

const DATE_RE = /(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{4}|\d{2})(?!\d)/g;

/** Toutes les dates jj-mm-aaaa / jj/mm/aaaa / jj.mm.aa d'un texte, en ISO. */
export function findDates(text: string): string[] {
  const out: string[] = [];
  const fixed = text.replace(/[Oo]/g, (c, i: number) =>
    /\d/.test(text[i - 1] ?? "") || /\d/.test(text[i + 1] ?? "") ? "0" : c,
  );
  for (const m of fixed.matchAll(DATE_RE)) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (m[3].length === 2) y += 2000;
    if (validDate(d, mo, y)) out.push(`${y}-${pad(mo)}-${pad(d)}`);
  }
  return out;
}

/** Première date du texte en ISO, ou null. */
export function parseDateFr(s: string): string | null {
  return findDates(s)[0] ?? null;
}

/** Ajoute des jours à une date ISO. */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/* ------------------------------------------------------------------ */
/* Casse : villes, rues, résidences, noms                              */
/* ------------------------------------------------------------------ */

const SMALL_WORDS = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "sur",
  "sous",
  "en",
  "et",
  "aux",
  "au",
  "a",
  "à",
  "l'",
  "d'",
]);
const STREET_WORDS = new Set([
  "rue",
  "avenue",
  "av",
  "av.",
  "ave",
  "boulevard",
  "bd",
  "bd.",
  "chemin",
  "ch",
  "ch.",
  "impasse",
  "imp",
  "allee",
  "allée",
  "place",
  "pl",
  "route",
  "rte",
  "traverse",
  "quai",
  "square",
  "montee",
  "montée",
  "cours",
  "voie",
  "passage",
  "promenade",
  "esplanade",
  "parvis",
  "rond-point",
  "lotissement",
  "lot",
  "résidence",
  "residence",
  "hameau",
  "quartier",
  "zac",
  "bis",
  "ter",
]);

function capWord(w: string): string {
  return w
    .split("-")
    .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join("-");
}

/**
 * "LE CANNET ROCHEVILLE" → "Le Cannet Rocheville", "PALAIS D'ORMESSON" → "Palais d'Ormesson",
 * "CAGNES SUR MER" → "Cagnes sur Mer". Les textes déjà en casse mixte sont conservés.
 */
export function titleCase(s: string, opts: { street?: boolean } = {}): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return t;
  if (/[a-zà-ÿ]/.test(t) && /[A-ZÀ-Ý]/.test(t) && t !== t.toUpperCase())
    return t;
  const words = t.toLowerCase().split(" ");
  return words
    .map((w, i) => {
      if (/^\d/.test(w))
        return w
          .toUpperCase()
          .replace(/(\d)(BIS|TER)$/, "$1 $2")
          .toLowerCase()
          .replace(
            /^(\d+)([a-z])$/,
            (_x, n: string, l: string) => n + l.toUpperCase(),
          );
      const apo = w.match(/^([ldj]|qu)'(.+)$/);
      if (apo)
        return (i === 0 ? capWord(apo[1]) : apo[1]) + "'" + capWord(apo[2]);
      if (i > 0 && SMALL_WORDS.has(w)) return w;
      if (opts.street && STREET_WORDS.has(w) && i > 0) return w;
      if (opts.street && STREET_WORDS.has(w) && i === 0) return capWord(w);
      return capWord(w);
    })
    .join(" ");
}

export function capitalizeCity(s: string): string {
  return titleCase(s.replace(/\s+CEDEX(\s*\d+)?$/i, ""));
}

/** Civilités reconnues en tête d'un nom d'occupant. */
export const CIVILITY_RE =
  /^(M\.?\s?OU\s?MME|MR\s?OU\s?MME|MME|MADAME|MLLE|MADEMOISELLE|MR|M\.|M|MONSIEUR|MRS|MM|M\.\s?ET\s?MME|M\s?ET\s?MME|MR\s?ET\s?MME|MME\s?ET\s?M)\b\.?\s+/i;

/** "MME DUPONT MARIE" → "Mme Dupont Marie" */
export function formatPersonName(s: string): string {
  const t = s.replace(/\s+/g, " ").trim();
  const m = t.match(CIVILITY_RE);
  let civ = "";
  let rest = t;
  if (m) {
    const c = norm(m[1]).replace(/\s/g, "");
    civ =
      c === "MME" || c === "MADAME"
        ? "Mme"
        : c === "MLLE" || c === "MADEMOISELLE"
          ? "Mlle"
          : c.includes("ET") || c.includes("OU")
            ? c.includes("OU")
              ? "M. ou Mme"
              : "M. et Mme"
            : c === "MM" || c === "MRS"
              ? "MM."
              : "M.";
    rest = t.slice(m[0].length);
  }
  const name = titleCase(rest.toUpperCase());
  return civ ? `${civ} ${name}` : name;
}

/* ------------------------------------------------------------------ */
/* Code postal + ville                                                 */
/* ------------------------------------------------------------------ */

export interface CpVille {
  codePostal: string;
  ville: string;
  /** Index de début du code postal dans la chaîne */
  index: number;
}

/**
 * Extrait "06110 LE CANNET ROCHEVILLE" → { codePostal: "06110", ville: "Le Cannet Rocheville" }.
 * Tolère "06 110", "O6110" et une ponctuation parasite.
 */
export function extractCpVille(s: string): CpVille | null {
  const fixed = s.replace(/\b[Oo](?=\d{4}\b)/g, "0");
  const re =
    /(?:^|[^\d])((?:0[1-9]|[1-8]\d|9[0-8])\s?\d{3})(?!\d)[\s,.\-]*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’\- ]{1,40})/;
  const m = fixed.match(re);
  if (!m || m.index === undefined) return null;
  const cp = m[1].replace(/\s/g, "");
  let ville = m[2]
    .replace(/\s+(T[EÉ]L|TEL|FAX|PORTABLE|MOBILE|CEDEX)\b.*$/i, "")
    .replace(/[\s'’\-]+$/, "")
    .trim();
  // une ville ne contient pas de mots de libellés
  ville = ville.split(/\s{2,}/)[0];
  if (ville.length < 2) return null;
  const index = m.index + m[0].indexOf(m[1]);
  return { codePostal: cp, ville: capitalizeCity(ville), index };
}

/** Indique si une ligne ressemble à une adresse postale (numéro + type de voie). */
export function looksLikeStreet(s: string): boolean {
  const n = norm(s);
  return /\b(RUE|AV|AVENUE|BD|BOULEVARD|CHEMIN|CHE|IMPASSE|ALLEE|PLACE|ROUTE|RTE|TRAVERSE|QUAI|SQUARE|MONTEE|COURS|VOIE|PASSAGE|PROMENADE|ESPLANADE|LOTISSEMENT|HAMEAU|QUARTIER|DOMAINE|RESIDENCE|PARC)\b/.test(
    n,
  );
}

/** Retire la ponctuation parasite en début/fin. */
export function trimJunk(s: string): string {
  return s
    .replace(/^[\s:;.,\-_|=<>»*]+/, "")
    .replace(/[\s:;,\-_|=<«*]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}
