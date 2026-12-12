/**
 * Logique pure de l'annuaire (aucune dépendance Firebase) : normalisation,
 * fusion des fiches, recherche de correspondance, texte de recherche.
 *
 * Règles métier de l'« Annuaire SPM » conservées :
 *  - JAMAIS d'attestation dans l'annuaire ; devis seulement une fois finalisé.
 *  - `sub` = identité de la fiche uniquement (jamais d'historique) ; BT et devis vont dans `docs`.
 *  - Codes d'accès sans doublon (mis à jour s'ils changent).
 *  - Homonymes : une résidence se reconnaît par nom normalisé ET ville (et bailleur si connu).
 */
import type { AccessCode, Contact, ContactCategory, ContactDoc, ContactPhone } from '../shared/models';

/* ------------------------------------------------------------------ */
/* Normalisation                                                        */
/* ------------------------------------------------------------------ */

/** Minuscules, sans accents (é → e, œ → oe…). */
export function stripAccents(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .toLowerCase();
}

/** Clé de comparaison : minuscules, sans accents, ponctuation → espace, espaces compactés. */
export function normaliseKey(s: string | undefined | null): string {
  return stripAccents(s ?? '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const RESIDENCE_PREFIX = /^(?:residence|res|resid|cite|domaine|groupe|ensemble)\s+/;

/** Clé d'un nom de résidence : « Résidence Les Pins » == « Les Pins ». */
export function residenceKey(s: string | undefined | null): string {
  const k = normaliseKey(s);
  const stripped = k.replace(RESIDENCE_PREFIX, '');
  return stripped || k;
}

/** Clé d'une ville : « CANNES CEDEX 2 » == « Cannes », « St-Laurent » == « Saint Laurent ». */
export function villeKey(s: string | undefined | null): string {
  return normaliseKey(s)
    .replace(/\bcedex(?:\s+\d+)?\b/g, '')
    .replace(/\bste\b/g, 'sainte')
    .replace(/\bst\b/g, 'saint')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Clé du nom d'une fiche selon sa catégorie. */
export function nomKey(cat: ContactCategory, nom: string): string {
  return cat === 'Résidences' ? residenceKey(nom) : normaliseKey(nom);
}

/** Slug ASCII pour identifiants Firestore / Storage. */
export function slugify(s: string, maxLen = 140): string {
  const slug = normaliseKey(s).replace(/\s+/g, '-');
  return slug.slice(0, maxLen).replace(/-+$/g, '');
}

/** Identifiant déterministe d'une fiche : slug(cat + nom + ville). Même formule dans l'import et les triggers. */
export function contactIdFor(cat: ContactCategory, nom: string, ville: string): string {
  const id = slugify(`${cat} ${nomKey(cat, nom)} ${villeKey(ville)}`);
  return id || 'contact';
}

/* ------------------------------------------------------------------ */
/* Téléphones                                                           */
/* ------------------------------------------------------------------ */

/** Chiffres d'un numéro, +33 / 0033 ramené au format national 0X. */
export function phoneDigits(numero: string): string {
  let d = (numero ?? '').replace(/\D+/g, '');
  if (d.startsWith('0033')) d = d.slice(4);
  else if (d.startsWith('33') && d.length === 11) d = d.slice(2);
  if (d.length === 9 && /^[1-9]/.test(d)) d = '0' + d;
  return d;
}

/** « 0612345678 » → « 06 12 34 56 78 » (numéros français à 10 chiffres), sinon inchangé. */
export function formatPhone(numero: string): string {
  const d = phoneDigits(numero);
  if (d.length === 10 && d.startsWith('0')) return d.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  return (numero ?? '').trim();
}

/** Fusionne des téléphones sans doublon (comparaison sur les chiffres uniquement). Les existants gardent leur libellé. */
export function mergePhones(existing: ContactPhone[] = [], incoming: ContactPhone[] = []): ContactPhone[] {
  const out: ContactPhone[] = [];
  const seen = new Set<string>();
  for (const p of [...existing, ...incoming]) {
    if (!p || !p.numero) continue;
    const key = phoneDigits(p.numero);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ label: (p.label || 'Appeler').trim(), numero: p.numero.trim() });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Codes d'accès                                                        */
/* ------------------------------------------------------------------ */

/**
 * Fusionne des codes d'accès sans doublon :
 *  - même libellé (normalisé) → le code est mis à jour avec la valeur entrante ;
 *  - même code sous un libellé vide / générique → pas de doublon ;
 *  - sinon ajouté.
 */
export function mergeCodes(existing: AccessCode[] = [], incoming: AccessCode[] = []): AccessCode[] {
  const out: AccessCode[] = [];
  const upsert = (c: AccessCode) => {
    if (!c) return;
    const label = (c.label ?? '').trim();
    const code = (c.code ?? '').trim();
    if (!code) return;
    const lk = normaliseKey(label);
    const ck = normaliseKey(code);
    const sameLabel = lk ? out.findIndex((o) => normaliseKey(o.label) === lk) : -1;
    if (sameLabel >= 0) {
      out[sameLabel] = { label: out[sameLabel].label || label, code };
      return;
    }
    const sameCode = out.findIndex((o) => normaliseKey(o.code) === ck);
    if (sameCode >= 0) {
      // Même code : on garde un seul exemplaire, en complétant le libellé s'il manquait.
      if (!out[sameCode].label && label) out[sameCode] = { label, code: out[sameCode].code };
      return;
    }
    out.push({ label, code });
  };
  existing.forEach(upsert);
  incoming.forEach(upsert);
  return out;
}

/* ------------------------------------------------------------------ */
/* Documents                                                            */
/* ------------------------------------------------------------------ */

/** Vrai si le texte évoque une attestation / un compte rendu d'intervention (interdit dans l'annuaire). */
export function looksLikeAttestation(...texts: (string | undefined | null)[]): boolean {
  return texts.some((t) => {
    const k = normaliseKey(t);
    return /\battest/.test(k) || /\bcompte rendu\b/.test(k) || /(^|\s)cr intervention\b/.test(k);
  });
}

/** Un document est-il admissible dans l'annuaire ? (types connus, jamais d'attestation) */
export function isAllowedDoc(doc: ContactDoc): boolean {
  if (!doc || !doc.numero || !doc.storagePath) return false;
  if (!['BT', 'Devis', 'BPU', 'Autre'].includes(doc.type)) return false;
  const base = doc.storagePath.split('/').pop() ?? '';
  return !looksLikeAttestation(doc.numero, base);
}

function docKey(d: ContactDoc): string {
  return `${d.type}|${normaliseKey(d.numero)}`;
}

/**
 * Ajoute ou remplace un document (dédoublonné par type + numéro normalisé).
 * Les champs absents du document entrant sont conservés. Les attestations sont refusées.
 * Tri : date décroissante, sans date à la fin, puis numéro.
 */
export function upsertDoc(docs: ContactDoc[] = [], doc: ContactDoc): ContactDoc[] {
  const list = docs.filter(isAllowedDoc).map((d) => ({ ...d }));
  if (isAllowedDoc(doc)) {
    const k = docKey(doc);
    const idx = list.findIndex((d) => docKey(d) === k);
    const clean = stripUndefined({ ...doc });
    if (idx >= 0) list[idx] = { ...list[idx], ...clean };
    else list.push(clean);
  }
  return sortDocs(list);
}

export function sortDocs(docs: ContactDoc[]): ContactDoc[] {
  return [...docs].sort((a, b) => {
    const da = a.date ?? '';
    const db = b.date ?? '';
    if (da !== db) {
      if (!da) return 1;
      if (!db) return -1;
      return da < db ? 1 : -1;
    }
    return a.numero.localeCompare(b.numero, 'fr');
  });
}

/* ------------------------------------------------------------------ */
/* Adresse : bâtiment / étage / logement                                */
/* ------------------------------------------------------------------ */

export interface BatEtageLogt {
  bat?: string;
  etage?: string;
  logt?: string;
}

const RX_BAT = /\b(?:batiment|bat|bt|immeuble|imm)\s*(?:n\s*)?([a-z]{1,2}\d{0,2}|\d{1,3}[a-z]?)\b/;
const RX_ETAGE_AFTER = /\b(?:etage|etg|et)\s*(?:n\s*)?(rdc|\d{1,2})\b/;
const RX_ETAGE_BEFORE = /\b(\d{1,2})\s*(?:er|e|eme|ieme|em)?\s*etage\b/;
const RX_RDC = /\b(?:rdc|rez de chaussee)\b/;
const RX_LOGT = /\b(?:logement|logt|lgt|log|appartement|appart|appt|apt|app|porte)\s*(?:n\s*)?([a-z]?\d{1,5}[a-z]?)\b/;

/** Extrait bâtiment / étage / logement d'une adresse (« 12 av X, Bât B, 2e étage, Apt 34 »). */
export function parseBatEtageLogt(rue: string | undefined | null): BatEtageLogt {
  const k = normaliseKey(rue);
  const out: BatEtageLogt = {};
  if (!k) return out;
  const bat = RX_BAT.exec(k);
  if (bat) out.bat = bat[1].toUpperCase();
  const before = RX_ETAGE_BEFORE.exec(k);
  const after = RX_ETAGE_AFTER.exec(k);
  if (before) out.etage = before[1];
  else if (after) out.etage = after[1] === 'rdc' ? 'RDC' : after[1];
  else if (RX_RDC.test(k)) out.etage = 'RDC';
  const logt = RX_LOGT.exec(k);
  if (logt) out.logt = logt[1].toUpperCase();
  return out;
}

/** « Bât B · 2e étage · Logt 34 » (parties trouvées seulement). */
export function formatBatEtageLogt(p: BatEtageLogt): string {
  const parts: string[] = [];
  if (p.bat) parts.push(`Bât ${p.bat}`);
  if (p.etage) parts.push(p.etage === 'RDC' ? 'RDC' : p.etage === '1' ? '1er étage' : `${p.etage}e étage`);
  if (p.logt) parts.push(`Logt ${p.logt}`);
  return parts.join(' · ');
}

/** Retire de la rue les segments bâtiment / étage / logement (pour l'adresse d'une résidence). */
export function streetOnly(rue: string | undefined | null): string {
  const segs = (rue ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isPart = (s: string) => {
    const p = parseBatEtageLogt(s);
    return !!(p.bat || p.etage || p.logt);
  };
  // Le premier segment (la rue) est toujours gardé ; les suivants seulement s'ils ne décrivent pas bât/étage/logt.
  return segs.filter((s, i) => i === 0 || !isPart(s)).join(', ');
}

/** « rue, 06400 Cannes » */
export function formatAdresse(rue: string | undefined, codePostal: string | undefined, ville: string | undefined): string {
  const tail = [codePostal, ville].map((s) => (s ?? '').trim()).filter(Boolean).join(' ');
  return [(rue ?? '').trim(), tail].filter(Boolean).join(', ');
}

/* ------------------------------------------------------------------ */
/* Texte de recherche                                                   */
/* ------------------------------------------------------------------ */

type SearchSource = Pick<Contact, 'nom' | 'sub' | 'adresse' | 'ville' | 'tels' | 'codes' | 'docs'> &
  Partial<Pick<Contact, 'residence' | 'bailleur' | 'mail'>>;

/** Recalcule `searchText` : minuscules sans accents, chiffres des téléphones, codes, n° et objets des docs. */
export function buildSearchText(c: SearchSource): string {
  const parts: string[] = [c.nom, c.sub, c.adresse, c.ville, c.residence ?? '', c.bailleur ?? '', c.mail ?? ''];
  for (const t of c.tels ?? []) {
    parts.push(phoneDigits(t.numero), t.numero);
  }
  for (const code of c.codes ?? []) parts.push(code.label, code.code);
  for (const d of c.docs ?? []) {
    parts.push(d.numero, d.objet ?? '');
    const digits = d.numero.replace(/\D+/g, '');
    if (digits) parts.push(digits);
  }
  const words = stripAccents(parts.filter(Boolean).join(' '))
    .replace(/[^a-z0-9@.+\-' ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  // Dédoublonne les mots en gardant l'ordre.
  return Array.from(new Set(words)).join(' ');
}

/* ------------------------------------------------------------------ */
/* Correspondance (homonymes)                                           */
/* ------------------------------------------------------------------ */

export interface MatchQuery {
  cat: ContactCategory;
  nom: string;
  ville?: string;
  bailleur?: string;
  /** Pour un locataire : nom de la résidence (évite de confondre deux homonymes) */
  residence?: string;
}

type MatchCandidate = Pick<Contact, 'id' | 'cat' | 'nom' | 'ville'> & Partial<Pick<Contact, 'bailleur' | 'residence'>>;

/**
 * Cherche la fiche existante correspondant à `q` :
 *  - même catégorie et nom normalisé ;
 *  - même ville normalisée (si l'une des deux villes est inconnue : accepté seulement s'il n'y a qu'un candidat) ;
 *  - bailleurs différents (tous deux connus) → rejet ;
 *  - locataire : résidences différentes (toutes deux connues) → rejet.
 * Renvoie null si aucun candidat sûr.
 */
export function findMatch<T extends MatchCandidate>(candidates: T[], q: MatchQuery): T | null {
  const nk = nomKey(q.cat, q.nom);
  if (!nk) return null;
  const vk = villeKey(q.ville);
  const bk = normaliseKey(q.bailleur);
  const rk = residenceKey(q.residence);

  const pool = candidates.filter((c) => {
    if (!c || c.cat !== q.cat) return false;
    if (nomKey(c.cat, c.nom) !== nk) return false;
    const cbk = normaliseKey(c.bailleur);
    if (bk && cbk && !sameBailleur(bk, cbk)) return false;
    if (q.cat === 'Locataires') {
      const crk = residenceKey(c.residence);
      if (rk && crk && rk !== crk) return false;
    }
    return true;
  });

  const exactVille = pool.filter((c) => vk && villeKey(c.ville) === vk);
  const pick = (list: T[]): T | null => {
    if (!list.length) return null;
    // Préférence : même bailleur connu, puis id le plus petit (déterministe).
    const sorted = [...list].sort((a, b) => {
      const sa = bk && normaliseKey(a.bailleur) && sameBailleur(bk, normaliseKey(a.bailleur)) ? 0 : 1;
      const sb = bk && normaliseKey(b.bailleur) && sameBailleur(bk, normaliseKey(b.bailleur)) ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    return sorted[0];
  };
  if (exactVille.length) return pick(exactVille);

  // Ville inconnue d'un côté : seulement si le candidat est unique (sinon risque d'homonyme).
  const unknownVille = pool.filter((c) => !vk || !villeKey(c.ville));
  if (unknownVille.length === 1) return unknownVille[0];
  return null;
}

/** « Erilia » == « ERILIA SA », « CDC Habitat » == « CDC Habitat Social »… (inclusion de mots). */
function sameBailleur(a: string, b: string): boolean {
  if (a === b) return true;
  const wa = a.split(' ');
  const wb = b.split(' ');
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  return short.every((w) => long.includes(w));
}

/* ------------------------------------------------------------------ */
/* Fusion de fiches                                                     */
/* ------------------------------------------------------------------ */

/** Données entrantes pour une fiche (trigger ou import). */
export interface ContactPatch {
  cat: ContactCategory;
  nom: string;
  sub?: string;
  adresse?: string;
  ville?: string;
  bailleur?: string;
  residence?: string;
  residenceContactId?: string;
  gestionnaireContactId?: string;
  mail?: string;
  tels?: ContactPhone[];
  codes?: AccessCode[];
  docs?: ContactDoc[];
}

const FILL_FIELDS = [
  'sub',
  'adresse',
  'ville',
  'bailleur',
  'residence',
  'residenceContactId',
  'gestionnaireContactId',
  'mail',
] as const;

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/**
 * Fusionne `patch` dans la fiche `existing` (ou crée la fiche si null).
 *  - Champs texte : une valeur non vide déjà présente (éventuellement saisie à la main) n'est
 *    jamais remplacée ; un champ vide est complété avec la valeur entrante.
 *  - Téléphones / codes / documents : fusion sans doublon (documents : ajout ou remplacement par n°).
 *  - `searchText` toujours recalculé ; `updatedAt` = now seulement si quelque chose a changé.
 */
export function mergeContact(
  existing: Contact | null,
  id: string,
  patch: ContactPatch,
  now: number,
): { contact: Contact; changed: boolean } {
  const base: Contact = existing
    ? {
        ...existing,
        tels: existing.tels ?? [],
        codes: existing.codes ?? [],
        docs: existing.docs ?? [],
        sub: existing.sub ?? '',
        adresse: existing.adresse ?? '',
        ville: existing.ville ?? '',
      }
    : {
        id,
        cat: patch.cat,
        nom: (patch.nom ?? '').trim(),
        sub: '',
        adresse: '',
        ville: '',
        tels: [],
        codes: [],
        docs: [],
        searchText: '',
        createdAt: now,
        updatedAt: now,
      };

  const next: Contact = { ...base, id: existing?.id ?? id };
  if (isBlank(next.nom) && !isBlank(patch.nom)) next.nom = patch.nom.trim();
  for (const f of FILL_FIELDS) {
    const incoming = patch[f];
    if (isBlank(next[f]) && !isBlank(incoming)) {
      (next as unknown as Record<string, string>)[f] = (incoming as string).trim();
    }
  }
  next.tels = mergePhones(next.tels, patch.tels ?? []);
  next.codes = mergeCodes(next.codes, patch.codes ?? []);
  let docs = next.docs.filter(isAllowedDoc);
  for (const d of patch.docs ?? []) docs = upsertDoc(docs, d);
  next.docs = sortDocs(docs);
  next.searchText = buildSearchText(next);

  const changed = !existing || stableJson(comparable(existing)) !== stableJson(comparable(next));
  if (changed && existing) next.updatedAt = now;
  return { contact: stripUndefined(next), changed };
}

function comparable(c: Contact): Omit<Contact, 'updatedAt' | 'createdAt'> {
  const { updatedAt: _u, createdAt: _c, ...rest } = stripUndefined({ ...c });
  return rest;
}

/** JSON à clés triées (comparaison indépendante de l'ordre des champs). */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

/** Supprime récursivement les `undefined` (Firestore les refuse). */
export function stripUndefined<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => stripUndefined(x)) as unknown as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val !== undefined) out[k] = stripUndefined(val);
    }
    return out as T;
  }
  return v;
}
