/**
 * Import de l'« Annuaire SPM » existant (page HTML contenant `const DATA=[...]`).
 * Fonctions pures : extraction du tableau, conversion en Contact, dédoublonnage,
 * liaison locataires → résidences. Le script scripts/import-annuaire.ts ne fait que les E/S.
 */
import type { AccessCode, Contact, ContactCategory, ContactDoc, ContactPhone } from '../partage/models';
import {
  contactIdFor,
  type ContactPatch,
  looksLikeAttestation,
  mergeContact,
  normaliseKey,
  residenceKey,
  villeKey,
} from './helpers';

/* ------------------------------------------------------------------ */
/* Format de l'ancien annuaire                                          */
/* ------------------------------------------------------------------ */

interface LegacyEntry {
  cat?: string;
  n?: string;
  sub?: string;
  addr?: string;
  tels?: { l?: string; n?: string }[];
  mail?: string;
  codes?: { l?: string; c?: string }[];
  docs?: { t?: string; n?: string; d?: string; o?: string; f?: string }[];
}

/* ------------------------------------------------------------------ */
/* Extraction de DATA dans le HTML                                      */
/* ------------------------------------------------------------------ */

/**
 * Renvoie le texte du tableau littéral affecté à `DATA` (const/let/var DATA = [...]),
 * trouvé par appariement des crochets en ignorant le contenu des chaînes.
 */
export function extractDataArrayText(html: string): string {
  const decl = /\b(?:const|let|var)\s+DATA\s*=\s*/g;
  const m = decl.exec(html);
  if (!m) throw new Error('Déclaration « const DATA= » introuvable dans le fichier HTML.');
  let i = m.index + m[0].length;
  if (html[i] !== '[') throw new Error(`« DATA= » n'est pas suivi d'un tableau (caractère trouvé : ${JSON.stringify(html[i])}).`);
  const start = i;
  let depth = 0;
  let quote: string | null = null;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (ch === '\\') {
        i++; // caractère échappé
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '[' || ch === '{') {
      depth++;
    } else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return html.slice(start, i + 1);
      if (depth < 0) break;
    }
  }
  throw new Error('Tableau DATA non terminé (crochets déséquilibrés).');
}

/** Extrait et parse le tableau DATA (JSON). */
export function extractData(html: string): LegacyEntry[] {
  const text = extractDataArrayText(html);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(`Le tableau DATA n'est pas du JSON valide : ${(e as Error).message}`);
  }
  if (!Array.isArray(parsed)) throw new Error('DATA n\'est pas un tableau.');
  return parsed.filter((x): x is LegacyEntry => !!x && typeof x === 'object');
}

/* ------------------------------------------------------------------ */
/* Conversions                                                          */
/* ------------------------------------------------------------------ */

const CATEGORIES: ContactCategory[] = ['Locataires', 'Résidences', 'Gestionnaires', 'Fournisseurs', 'BPU'];

function mapCategory(cat: string | undefined): ContactCategory | null {
  const k = normaliseKey(cat);
  return CATEGORIES.find((c) => normaliseKey(c) === k) ?? null;
}

/** « 05/03/2026 » → « 2026-03-05 » ; accepte aussi d/m/yy et un ISO déjà formé. Invalide → undefined. */
export function frDateToIso(d: string | undefined): string | undefined {
  const s = (d ?? '').trim();
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(s);
  if (!m) return undefined;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = Number(m[3]);
  if (m[3].length === 2) year += 2000;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Ville d'une adresse « 12 av X, 06400 Cannes » (ou dernier segment s'il n'y a pas de code postal). */
export function villeFromAddr(addr: string | undefined): string {
  const s = (addr ?? '').trim();
  if (!s) return '';
  const m = /\b\d{5}\s+([^,\d][^,]*)$/.exec(s);
  if (m) return m[1].trim();
  const segs = s.split(',').map((x) => x.trim()).filter(Boolean);
  return segs.length > 1 ? segs[segs.length - 1].replace(/^\d{5}\s*/, '').trim() : '';
}

/** Type de document de l'ancien annuaire → ContactDoc.type (null = attestation, refusée). */
export function mapDocType(t: string | undefined): ContactDoc['type'] | null {
  const k = normaliseKey(t);
  if (looksLikeAttestation(t)) return null;
  if (k === 'bt' || k.startsWith('bon')) return 'BT';
  if (k.startsWith('devis')) return 'Devis';
  if (k === 'bpu') return 'BPU';
  return 'Autre';
}

export function basename(p: string): string {
  return (p ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';
}

/** Chemin Storage d'un document importé ; devis et BPU (prix) dans un dossier lu par le bureau seul. */
function storagePathFor(contactId: string, file: string, type: string): string {
  return `${type === 'Devis' || type === 'BPU' ? 'annuaire-bureau' : 'annuaire'}/${contactId}/${basename(file)}`;
}

export interface PlannedUpload {
  contactId: string;
  /** Chemin relatif d'origine (« docs/BT-2026-1.pdf ») */
  sourceFile: string;
  storagePath: string;
}

interface SkippedItem {
  contact: string;
  reason: string;
  detail?: string;
}

interface MappedEntry {
  id: string;
  patch: ContactPatch;
  uploads: PlannedUpload[];
  skipped: SkippedItem[];
}

/** Convertit une entrée de l'ancien annuaire (null si catégorie inconnue ou nom vide). */
export function mapEntry(e: LegacyEntry): MappedEntry | { skipped: SkippedItem } {
  const nom = (e.n ?? '').trim();
  const cat = mapCategory(e.cat);
  if (!cat) return { skipped: { contact: nom || '(sans nom)', reason: 'catégorie inconnue', detail: e.cat } };
  if (!nom) return { skipped: { contact: '(sans nom)', reason: 'nom vide', detail: cat } };

  const adresse = (e.addr ?? '').trim();
  const ville = villeFromAddr(adresse);
  const id = contactIdFor(cat, nom, ville);
  const skipped: SkippedItem[] = [];
  const uploads: PlannedUpload[] = [];

  const tels: ContactPhone[] = (e.tels ?? [])
    .filter((t) => t && (t.n ?? '').trim())
    .map((t) => ({ label: (t.l ?? '').trim() || 'Appeler', numero: (t.n ?? '').trim() }));
  const codes: AccessCode[] = (e.codes ?? [])
    .filter((c) => c && (c.c ?? '').trim())
    .map((c) => ({ label: (c.l ?? '').trim(), code: (c.c ?? '').trim() }));

  const docs: ContactDoc[] = [];
  for (const d of e.docs ?? []) {
    if (!d) continue;
    const numero = (d.n ?? '').trim();
    const type = mapDocType(d.t);
    if (!type || looksLikeAttestation(numero, basename(d.f ?? ''))) {
      skipped.push({ contact: nom, reason: 'attestation (jamais dans l\'annuaire)', detail: numero || d.f });
      continue;
    }
    if (!numero && !d.f) continue;
    if (!d.f) {
      skipped.push({ contact: nom, reason: 'document sans fichier', detail: numero });
      continue;
    }
    const storagePath = storagePathFor(id, d.f, type);
    const doc: ContactDoc = { type, numero: numero || basename(d.f), storagePath };
    const date = frDateToIso(d.d);
    if (date) doc.date = date;
    if ((d.o ?? '').trim()) doc.objet = (d.o ?? '').trim();
    docs.push(doc);
    uploads.push({ contactId: id, sourceFile: d.f, storagePath });
  }

  const patch: ContactPatch = {
    cat,
    nom,
    sub: (e.sub ?? '').trim(),
    adresse,
    ville,
    mail: (e.mail ?? '').trim() || undefined,
    tels,
    codes,
    docs,
  };
  return { id, patch, uploads, skipped };
}

/* ------------------------------------------------------------------ */
/* Liaison locataire → résidence                                        */
/* ------------------------------------------------------------------ */

function containsWords(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Résidence citée dans le `sub` d'un locataire : nom normalisé présent en mots entiers,
 * dans la même ville (homonymes). Le nom le plus long l'emporte ; ambiguïté → null.
 */
function findResidenceForTenant(tenant: Pick<Contact, 'sub' | 'ville'>, residences: Contact[]): Contact | null {
  const subK = normaliseKey(tenant.sub);
  if (!subK) return null;
  const vk = villeKey(tenant.ville);
  const hits = residences.filter((r) => {
    if (r.cat !== 'Résidences') return false;
    const full = normaliseKey(r.nom);
    const short = residenceKey(r.nom);
    if (short.length < 3) return false;
    if (!containsWords(subK, full) && !containsWords(subK, short)) return false;
    const rv = villeKey(r.ville);
    return vk ? rv === vk : true;
  });
  if (!hits.length) return null;
  const best = Math.max(...hits.map((r) => residenceKey(r.nom).length));
  const top = hits.filter((r) => residenceKey(r.nom).length === best);
  if (top.length !== 1) return null;
  if (!vk && hits.length > 1) return null; // ville inconnue et plusieurs candidats : prudence
  return top[0];
}

/* ------------------------------------------------------------------ */
/* Import complet (pur)                                                 */
/* ------------------------------------------------------------------ */

interface ImportResult {
  contacts: Contact[];
  uploads: PlannedUpload[];
  skipped: SkippedItem[];
  /** Nombre d'entrées fusionnées avec une précédente (même cat + nom + ville) */
  duplicatesMerged: number;
  countsByCategory: Record<string, number>;
  linkedTenants: number;
}

/**
 * Convertit tout le tableau DATA : dédoublonnage sur (cat, nom normalisé, ville),
 * fusion sans doublon des téléphones / codes / documents, liaison locataires → résidences.
 */
export function buildImport(entries: LegacyEntry[], now: number): ImportResult {
  const byId = new Map<string, Contact>();
  const uploadsByPath = new Map<string, PlannedUpload>();
  const skipped: SkippedItem[] = [];
  let duplicatesMerged = 0;

  for (const e of entries) {
    const mapped = mapEntry(e);
    if (!('id' in mapped)) {
      skipped.push(mapped.skipped);
      continue;
    }
    skipped.push(...mapped.skipped);
    const existing = byId.get(mapped.id) ?? null;
    if (existing) duplicatesMerged++;
    byId.set(mapped.id, mergeContact(existing, mapped.id, mapped.patch, now).contact);
    for (const u of mapped.uploads) uploadsByPath.set(u.storagePath, u);
  }

  const contacts = [...byId.values()];
  const residences = contacts.filter((c) => c.cat === 'Résidences');
  let linkedTenants = 0;
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    if (c.cat !== 'Locataires' || c.residenceContactId) continue;
    const r = findResidenceForTenant(c, residences);
    if (!r) continue;
    contacts[i] = mergeContact(c, c.id, { cat: c.cat, nom: c.nom, residence: r.nom, residenceContactId: r.id }, now).contact;
    linkedTenants++;
  }

  const countsByCategory: Record<string, number> = {};
  for (const c of contacts) countsByCategory[c.cat] = (countsByCategory[c.cat] ?? 0) + 1;

  contacts.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { contacts, uploads: [...uploadsByPath.values()], skipped, duplicatesMerged, countsByCategory, linkedTenants };
}

/** Résumé texte (dry-run). */
export function formatSummary(r: ImportResult, extra: { missingFiles?: string[] } = {}): string {
  const lines: string[] = [];
  lines.push(`Fiches : ${r.contacts.length} (dont ${r.duplicatesMerged} doublon(s) fusionné(s))`);
  for (const [cat, n] of Object.entries(r.countsByCategory).sort()) lines.push(`  ${cat} : ${n}`);
  lines.push(`Locataires reliés à une résidence : ${r.linkedTenants}`);
  lines.push(`Documents à envoyer dans Storage : ${r.uploads.length}`);
  if (extra.missingFiles?.length) {
    lines.push(`Fichiers introuvables localement : ${extra.missingFiles.length}`);
    for (const f of extra.missingFiles) lines.push(`  - ${f}`);
  }
  lines.push(`Éléments ignorés : ${r.skipped.length}`);
  for (const s of r.skipped) lines.push(`  - ${s.contact} : ${s.reason}${s.detail ? ` (${s.detail})` : ''}`);
  return lines.join('\n');
}
