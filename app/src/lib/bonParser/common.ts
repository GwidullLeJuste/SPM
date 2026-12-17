/**
 * Briques communes aux lecteurs par bailleur.
 */
import type { ExtractedFields, LieuType } from "@/types/models";

import {
  CIVILITY_RE,
  extractCpVille,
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
const KNOWN_LABELS = [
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

function isLabel(s: string): boolean {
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
