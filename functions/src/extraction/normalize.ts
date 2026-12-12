/**
 * Post-traitement pur (sans I/O) de la sortie du modèle -> ExtractedFields.
 * Toutes les fonctions sont testées dans normalize.test.ts.
 */
import type { ExtractedFields, LieuType, Locataire } from '../shared/models';
import type { RawExtraction } from './schema';

/** Supprime espaces multiples / en début et fin ; renvoie undefined si vide. */
export function clean(value: string | null | undefined): string | undefined {
  if (value == null) return undefined;
  const s = value.replace(/\s+/g, ' ').trim();
  return s.length ? s : undefined;
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Téléphone français au format "06 12 34 56 78".
 * Accepte +33, 0033, (0), points, tirets, espaces. Un numéro non reconnu
 * est renvoyé nettoyé tel quel ; undefined si aucun chiffre.
 */
export function normalizePhone(input: string | null | undefined): string | undefined {
  const raw = clean(input);
  if (!raw) return undefined;
  let digits = raw.replace(/\(0\)/g, '').replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('0033')) digits = '0' + digits.slice(4);
  else if (digits.startsWith('33') && digits.length === 11) digits = '0' + digits.slice(2);
  else if (digits.length === 9 && /^[1-9]/.test(digits)) digits = '0' + digits;
  if (/^0[1-9]\d{8}$/.test(digits)) {
    return digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  }
  return raw;
}

const LOWER_PARTICLES = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'aux', 'au', 'lès', 'les',
]);
const LEADING_ARTICLES = new Set(['le', 'la', 'les']);

/** Quartiers / lieux-dits -> commune (la ville sert de secteur d'intervention). */
const DISTRICT_TO_COMMUNE: Record<string, string> = {
  'cannes la bocca': 'Cannes',
  'la bocca': 'Cannes',
  'juan les pins': 'Antibes',
  'golfe juan': 'Vallauris',
  'cros de cagnes': 'Cagnes-sur-Mer',
  'nice cedex': 'Nice',
};

/** Orthographe officielle (accents) de communes fréquentes, indexée sans accents. */
const KNOWN_COMMUNES: string[] = [
  'Nice', 'Cannes', 'Le Cannet', 'Antibes', 'Vallauris', 'Grasse', 'Mougins', 'Menton',
  'Cagnes-sur-Mer', 'Saint-Laurent-du-Var', 'Villeneuve-Loubet', 'Mandelieu-la-Napoule',
  'Théoule-sur-Mer', 'La Trinité', 'Saint-André-de-la-Roche', 'Èze', 'Cap-d\'Ail',
  'Beausoleil', 'Roquebrune-Cap-Martin', 'Vence', 'Carros', 'La Gaude', 'Gattières',
  'Saint-Jeannet', 'Biot', 'Valbonne', 'Mouans-Sartoux', 'Pégomas', 'La Roquette-sur-Siagne',
  'Peymeinade', 'Le Bar-sur-Loup', 'La Colle-sur-Loup', 'Saint-Paul-de-Vence',
  'Tourrette-Levens', 'Contes', 'Drap', 'L\'Escarène', 'Falicon', 'Colomars',
  'Villefranche-sur-Mer', 'Beaulieu-sur-Mer', 'Saint-Jean-Cap-Ferrat', 'Fréjus',
  'Saint-Raphaël', 'Draguignan', 'Toulon', 'La Seyne-sur-Mer', 'Hyères', 'Marseille',
  'Aix-en-Provence', 'Saint-Martin-du-Var', 'Levens', 'Sospel', 'Breil-sur-Roya', 'Tende',
];

function communeKey(s: string): string {
  return stripAccents(s)
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/[\s-]+/g, ' ')
    .trim();
}

const KNOWN_BY_KEY = new Map(KNOWN_COMMUNES.map((c) => [communeKey(c), c]));

function capitalizeWord(w: string): string {
  if (!w) return w;
  // l'escarène, d'ail
  const m = /^([ld])'(.+)$/i.exec(w);
  if (m) return m[1].toUpperCase() + "'" + capitalizeWord(m[2]);
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/**
 * Nom de commune proprement capitalisé : "SAINT LAURENT DU VAR" ->
 * "Saint-Laurent-du-Var", "LE CANNET" -> "Le Cannet", "CANNES LA BOCCA" -> "Cannes".
 * Supprime "CEDEX" et numéros d'arrondissement / codes postaux collés.
 */
export function normalizeCity(input: string | null | undefined): string | undefined {
  let s = clean(input);
  if (!s) return undefined;
  s = s
    .replace(/’/g, "'")
    .replace(/\bcedex\b.*$/i, '')
    .replace(/\b\d{5}\b/g, '')
    .replace(/\b\d{1,2}\s*(e|ème|eme|er)?\b\s*$/i, '')
    .replace(/[,;]+/g, ' ')
    .trim();
  if (!s) return undefined;

  const key = communeKey(s);
  if (DISTRICT_TO_COMMUNE[key]) return DISTRICT_TO_COMMUNE[key];
  // "St" / "Ste" -> Saint / Sainte
  const expanded = key
    .split(' ')
    .map((w) => (w === 'st' ? 'saint' : w === 'ste' ? 'sainte' : w))
    .join(' ');
  if (DISTRICT_TO_COMMUNE[expanded]) return DISTRICT_TO_COMMUNE[expanded];
  const known = KNOWN_BY_KEY.get(expanded);
  if (known) return known;

  // Règle générale française : article initial séparé par un espace,
  // le reste relié par des traits d'union, particules en minuscules.
  const words = s
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((w) => (w === 'st' ? 'saint' : w === 'ste' ? 'sainte' : w));
  let prefix = '';
  let rest = words;
  if (words.length > 1 && LEADING_ARTICLES.has(words[0])) {
    prefix = capitalizeWord(words[0]) + ' ';
    rest = words.slice(1);
  }
  const body = rest
    .map((w, i) => (i > 0 && LOWER_PARTICLES.has(w) ? w : capitalizeWord(w)))
    .join('-');
  return prefix + body;
}

/** Bailleurs connus : motif (sans accents, minuscules) -> nom normalisé. */
const BAILLEURS: Array<[RegExp, string]> = [
  [/\berilia\b/, 'Erilia'],
  [/\bcdc\s*habitat\b/, 'CDC Habitat'],
  [/\bbatigere\b/, 'Batigère'],
  [/\b(cote\s*d\s*'?\s*azur\s*habitat|c\.?\s*a\.?\s*h\.?)\b/, "Côte d'Azur Habitat"],
  [/\bmetropole\b.*\bnice\b|\bnice\s*cote\s*d\s*'?\s*azur\b.*\bmetropole\b|\bmnca\b/, "Métropole Nice Côte d'Azur"],
  [/\bville\s+de\s+nice\b/, 'Ville de Nice'],
  [/\b13\s*habitat\b/, '13 Habitat'],
  [/\blogirem\b/, 'Logirem'],
  [/\bunicil\b/, 'Unicil'],
  [/\bimmobiliere\s+mediterranee\b/, 'Immobilière Méditerranée'],
  [/\bvar\s*habitat\b/, 'Var Habitat'],
];

export function normalizeBailleur(input: string | null | undefined): string | undefined {
  const s = clean(input);
  if (!s) return undefined;
  const key = stripAccents(s).toLowerCase().replace(/[’`]/g, "'");
  for (const [re, name] of BAILLEURS) if (re.test(key)) return name;
  return s;
}

/** Code postal français : 5 chiffres, sinon undefined. */
export function normalizePostalCode(input: string | null | undefined): string | undefined {
  const s = clean(input)?.replace(/\s/g, '');
  return s && /^\d{5}$/.test(s) ? s : undefined;
}

/** Date ISO yyyy-mm-dd valide (accepte aussi dd/mm/yyyy en secours). */
export function normalizeIsoDate(input: string | null | undefined): string | undefined {
  const s = clean(input);
  if (!s) return undefined;
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) {
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    return undefined;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return undefined;
  }
  return dt.toISOString().slice(0, 10);
}

/** Ajoute n jours (calendaires) à une date ISO yyyy-mm-dd. */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Convertit un délai textuel en jours : "48h" -> 2, "1 semaine" -> 7,
 * "urgent" -> 1, "15 jours" -> 15, "1 mois" -> 30. undefined si non reconnu.
 */
export function parseDelai(input: string | null | undefined): number | undefined {
  const s = clean(input);
  if (!s) return undefined;
  const t = stripAccents(s).toLowerCase();
  const num = /(\d+(?:[.,]\d+)?)\s*(h\b|heures?|hrs?|j\b|jours?|jrs?|sem(?:aines?)?\b|mois)/.exec(t);
  if (num) {
    const n = Number(num[1].replace(',', '.'));
    const unit = num[2];
    if (unit.startsWith('h')) return Math.max(1, Math.ceil(n / 24));
    if (unit.startsWith('j')) return Math.max(1, Math.round(n));
    if (unit.startsWith('sem')) return Math.round(n * 7);
    if (unit.startsWith('mois')) return Math.round(n * 30);
  }
  if (/\bune?\s+semaine\b/.test(t)) return 7;
  if (/\bun\s+mois\b/.test(t)) return 30;
  if (/urgen|immediat|sous\s+24/.test(t)) return 1;
  return undefined;
}

function normalizeDelaiNumber(n: number | null | undefined): number | undefined {
  if (n == null || !Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(365, Math.max(1, Math.round(n)));
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** Transforme la sortie brute du modèle en ExtractedFields propre. */
export function toExtractedFields(raw: RawExtraction): ExtractedFields {
  const warnings = (raw.warnings ?? []).map((w) => clean(w)).filter((w): w is string => !!w);
  const out: ExtractedFields = {};

  const numeroBon = clean(raw.numeroBon);
  if (numeroBon) out.numeroBon = numeroBon;
  const bailleur = normalizeBailleur(raw.bailleur);
  if (bailleur) out.bailleur = bailleur;
  const residence = clean(raw.residence);
  if (residence) out.residence = residence;

  const adresse: ExtractedFields['adresse'] = {};
  const rue = clean(raw.adresse?.rue);
  if (rue) adresse.rue = rue;
  const cpRaw = clean(raw.adresse?.codePostal);
  const cp = normalizePostalCode(cpRaw);
  if (cp) adresse.codePostal = cp;
  else if (cpRaw) warnings.push(`Code postal non reconnu : « ${cpRaw} ».`);
  const ville = normalizeCity(raw.adresse?.ville);
  if (ville) adresse.ville = ville;
  if (Object.keys(adresse).length) out.adresse = adresse;

  // Lieu / locataire
  let lieuType: LieuType | undefined = raw.lieuType ?? undefined;
  const nom = clean(raw.locataire?.nom);
  const telephone = normalizePhone(raw.locataire?.telephone);
  if (lieuType === 'logement_vide' || lieuType === 'parties_communes') {
    out.locataire = null;
  } else if (nom || telephone) {
    const loc: Locataire = { nom: nom ?? '' };
    if (telephone) loc.telephone = telephone;
    out.locataire = loc;
    lieuType = lieuType ?? 'logement_occupe';
    if (!nom) warnings.push('Téléphone du locataire trouvé mais nom absent.');
  }
  if (lieuType) out.lieuType = lieuType;

  const objet = clean(raw.objet);
  if (objet) out.objet = objet;

  const dateEmission = normalizeIsoDate(raw.dateEmission);
  if (dateEmission) out.dateEmission = dateEmission;
  else if (clean(raw.dateEmission)) warnings.push(`Date d'émission illisible : « ${clean(raw.dateEmission)} ».`);

  const delai = normalizeDelaiNumber(raw.delaiJours) ?? parseDelai(raw.delaiTexte);
  if (delai) out.delaiJours = delai;

  const echeanceExplicite = normalizeIsoDate(raw.dateEcheance);
  if (echeanceExplicite) out.dateEcheance = echeanceExplicite;
  else if (dateEmission && delai) out.dateEcheance = addDaysIso(dateEmission, delai);

  if (echeanceExplicite && dateEmission && echeanceExplicite < dateEmission) {
    warnings.push("La date limite indiquée est antérieure à la date d'émission : à vérifier.");
  }

  out.confidence = Math.round(clamp01(raw.confidence) * 100) / 100;
  if (warnings.length) out.warnings = Array.from(new Set(warnings));
  return out;
}
