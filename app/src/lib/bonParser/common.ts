/**
 * Briques communes aux lecteurs par bailleur.
 */
import type { ExtractedFields, LieuType } from "@/types/models";

import type { Doc, DocLine } from "./layout";
import {
  CIVILITY_RE,
  extractCpVille,
  findDates,
  findPhones,
  looksLikeStreet,
  norm,
  trimJunk,
} from "./normalize";

/** Champs en cours de construction + avertissements. */
export interface Draft extends ExtractedFields {
  warnings: string[];
}

export function newDraft(bailleur?: string): Draft {
  return { bailleur, warnings: [] };
}

/** Libellés connus : servent à ne pas prendre un libellé pour une valeur. */
export const KNOWN_LABELS = [
  "TRANCHE",
  "ENSEMBLE",
  "ESCALIER",
  "ETAGE",
  "LOGEMENT",
  "MODULE",
  "PROGRAMME",
  "ADRESSE",
  "TEL",
  "COMMENTAIRE",
  "LOCALISATION",
  "EMETTEUR",
  "SERVICE",
  "OBJET",
  "PROVENANCE",
  "PORTE",
  "ESC",
  "BAT",
  "BATIMENT",
];

export function isLabel(s: string): boolean {
  const n = norm(s)
    .replace(/[^A-Z ]/g, "")
    .trim();
  return KNOWN_LABELS.some((l) => n === l || n.startsWith(l + " "));
}

/** Mots qui signalent une partie commune quand ils décrivent l'intervention. */
const COMMON_AREA_RE =
  /\b(PARTIES? COMMUNES?|HALL|CAVES?|LOCAL|LOCAUX|PARKINGS?|GARAGES?|BOX|PORTAILS?|PORTILLONS?|ASCENSEURS?|TOITURES?|TOIT|TERRASSE COMMUNE|COURSIVES?|PORTE (D'?)?(IMMEUBLE|ENTREE|HALL)|PORTE IMMEUBLE|CAGE D'?ESCALIER|BOITES? AUX LETTRES|SERRURE PTT|PTT|LOCAL POUBELLES?|LOCAL VELOS?|DIGICODE|INTERPHONE COLLECTIF|ESPACES? VERTS?)\b/;
const VACANT_RE =
  /\b(VACANTS?|LOGEMENT LIBRE|LIBRE|LOGEMENT VIDE|VIDE|ETAT DES LIEUX|EDL|RELOCATION|RELOUER|REMISE EN ETAT DU LOGEMENT|PRE-?ETAT DES LIEUX)\b/;

/** Type de lieu selon le texte de l'intervention et la présence d'un locataire. */
export function guessLieuType(
  texts: (string | undefined)[],
  hasTenant: boolean,
): LieuType | undefined {
  const n = norm(texts.filter(Boolean).join(" \n "));
  if (VACANT_RE.test(n)) return "logement_vide";
  if (
    COMMON_AREA_RE.test(n) &&
    !(
      hasTenant &&
      /\b(PORTE PALIERE|LOGEMENT|APPARTEMENT|APPT|SEJOUR|CHAMBRE|CUISINE|SALLE DE BAIN|WC)\b/.test(
        n,
      )
    )
  )
    return "parties_communes";
  if (hasTenant) return "logement_occupe";
  return undefined;
}

/** Concatène des morceaux de texte sans doublons (comparaison normalisée). */
export function joinUnique(
  parts: (string | undefined | null)[],
  sep = " – ",
): string {
  const out: string[] = [];
  const seen: string[] = [];
  for (const p of parts) {
    const t = p ? trimJunk(p) : "";
    if (!t) continue;
    const k = norm(t).replace(/[^A-Z0-9]/g, "");
    if (!k) continue;
    if (seen.some((s) => s.includes(k))) continue;
    // si un morceau précédent est inclus dans celui-ci, on le remplace
    const idx = seen.findIndex((s) => k.includes(s));
    if (idx >= 0) {
      seen.splice(idx, 1);
      out.splice(idx, 1);
    }
    seen.push(k);
    out.push(t);
  }
  return out.join(sep);
}

/** Lignes d'adresse → { occupant?, rue, cp, ville } ; les lignes sont dans l'ordre vertical. */
export function splitAddressBlock(items: string[]): {
  occupant?: string;
  rue?: string;
  codePostal?: string;
  ville?: string;
} {
  const cleaned = items.map((s) => trimJunk(s)).filter((s) => s && !isLabel(s));
  let cpIdx = -1;
  let cp: ReturnType<typeof extractCpVille> = null;
  for (let i = 0; i < cleaned.length; i++) {
    const c = extractCpVille(cleaned[i]);
    if (c) {
      cpIdx = i;
      cp = c;
      break;
    }
  }
  const before = cpIdx >= 0 ? cleaned.slice(0, cpIdx) : cleaned;
  // texte situé avant le CP sur la même ligne (rare : "108 RUE X 06110 VILLE")
  if (cp && cpIdx >= 0) {
    const pre = trimJunk(cleaned[cpIdx].slice(0, cp.index));
    if (pre && (looksLikeStreet(pre) || /^\d/.test(pre))) before.push(pre);
  }
  let occupant: string | undefined;
  const lines = before.filter((l) => !/^T[EÉ]L\b/i.test(l));
  if (lines.length) {
    const first = lines[0];
    const isCiv = CIVILITY_RE.test(first);
    const nextIsStreet =
      lines.length >= 2 && (looksLikeStreet(lines[1]) || /^\d/.test(lines[1]));
    if (
      isCiv ||
      (nextIsStreet &&
        !looksLikeStreet(first) &&
        !/^\d/.test(first) &&
        /^[A-ZÀ-Ý' \-]+$/.test(norm(first)))
    ) {
      occupant = first;
      lines.shift();
    }
  }
  const rue =
    lines
      .join(", ")
      .replace(/^[-–\s]+/, "")
      .trim() || undefined;
  return { occupant, rue, codePostal: cp?.codePostal, ville: cp?.ville };
}

/** Premier numéro de téléphone dans un texte, en excluant certains numéros. */
export function firstPhone(
  text: string | undefined,
  exclude: (string | undefined)[] = [],
): string | undefined {
  if (!text) return undefined;
  return findPhones(text).find((p) => !exclude.includes(p));
}

/** Première date d'un texte. */
export function firstDate(text: string | undefined): string | undefined {
  if (!text) return undefined;
  return findDates(text)[0];
}

/** Texte d'une liste de lignes, dans l'ordre. */
export function textOf(lines: DocLine[], sep = " "): string {
  return lines.map((l) => l.text).join(sep);
}

/** Valeur courte (un "mot") après un libellé : dans la ligne, sinon la ligne à droite. */
export function shortValue(
  doc: Doc,
  label: string,
  opts: { from?: number; to?: number; pattern?: RegExp } = {},
): string | undefined {
  const hit = doc.findLabel(label, { from: opts.from, to: opts.to });
  if (!hit) return undefined;
  const pattern = opts.pattern ?? /^([A-Z0-9][A-Z0-9\-/]{0,7})\b/i;
  const tryText = (t: string): string | undefined => {
    const s = trimJunk(t);
    if (!s || isLabel(s)) return undefined;
    const m = s.match(pattern);
    return m ? m[1] : undefined;
  };
  const inLine = tryText(hit.rest);
  if (inLine) return inLine;
  if (hit.rest.trim()) return undefined; // la suite de la ligne est un autre libellé ou du bruit
  const right = doc.rightOf(hit.line)[0];
  if (right && right.x - (hit.line.x + hit.line.w) < doc.lineHeight * 6)
    return tryText(right.text);
  return undefined;
}
