/**
 * Accès Google Drive (Drive partagé) — fonctions prenant un client `drive_v3.Drive`
 * en paramètre pour pouvoir être testées avec un faux client.
 */
import { createHash } from 'crypto';
import type { drive_v3 } from 'googleapis';
import type { Readable } from 'stream';
import { FOLDER_MIME, driveFileUrl, escapeDriveQuery, sanitizeName } from './naming';

export type Drive = drive_v3.Drive;

/**
 * Réservation de la création d'un dossier Drive (transaction Firestore en production) :
 * deux déclenchements en même temps ne créent pas deux dossiers du même nom.
 */
export interface VerrouDossiers {
  /** `'pris'` : à nous de le créer ; `'occupe'` : un autre est en train ; `{ id }` : déjà créé */
  prendre(cle: string): Promise<'pris' | 'occupe' | { id: string }>;
  /** Enregistre le dossier créé (libère la réservation) */
  poser(cle: string, id: string): Promise<void>;
  /** Efface la réservation (création ratée, ou dossier supprimé du Drive) */
  oublier(cle: string): Promise<void>;
  attendre(ms: number): Promise<void>;
}

/** Contexte de recherche (corpora) : Drive partagé si la racine en fait partie. */
export interface DriveScope {
  driveId?: string;
  /** Sans verrou : recherche puis création, sans protection contre les doublons */
  verrou?: VerrouDossiers;
}

/** Clé de réservation d'un dossier : empreinte de « parent/nom » (id de document Firestore). */
function cleDossier(parentId: string, name: string): string {
  return createHash('sha1').update(`${parentId}/${name}`).digest('hex');
}

/** Propriété privée du dossier d'un bon : seul ce bon le retrouve et le déplace (jamais adopté par nom). */
const CLE_BON = 'spmBon';

/** Propriété privée posée sur chaque fichier copié : retrouvé au lieu d'être recréé. */
const CLE_FICHIER = 'spmCle';

/** Valeur de `CLE_FICHIER` (empreinte, les valeurs Drive sont courtes). */
function cleFichier(cle: string): string {
  return createHash('sha1').update(cle).digest('hex');
}

const scopeCache = new Map<string, DriveScope>();

/** Détermine (et met en cache) le Drive partagé contenant le dossier racine. */
export async function getDriveScope(drive: Drive, rootId: string): Promise<DriveScope> {
  const cached = scopeCache.get(rootId);
  if (cached) return cached;
  const res = await drive.files.get({ fileId: rootId, fields: 'id,driveId', supportsAllDrives: true });
  const scope: DriveScope = res.data.driveId ? { driveId: res.data.driveId } : {};
  scopeCache.set(rootId, scope);
  return scope;
}

/** Réinitialise les caches (tests). */
export function clearDriveCaches(): void {
  scopeCache.clear();
}

function listParams(scope: DriveScope): Partial<drive_v3.Params$Resource$Files$List> {
  return scope.driveId
    ? { corpora: 'drive', driveId: scope.driveId, supportsAllDrives: true, includeItemsFromAllDrives: true }
    : { corpora: 'user', supportsAllDrives: true, includeItemsFromAllDrives: true };
}

interface DriveFileRef {
  id: string;
  name?: string | null;
  webViewLink?: string | null;
}

/** Cherche un fichier / dossier par nom exact dans un dossier parent. */
async function findChild(
  drive: Drive,
  scope: DriveScope,
  parentId: string,
  name: string,
  opts: { folder?: boolean; bon?: string } = {},
): Promise<DriveFileRef | null> {
  const clauses = [
    `'${escapeDriveQuery(parentId)}' in parents`,
    `name = '${escapeDriveQuery(name)}'`,
    'trashed = false',
  ];
  if (opts.folder === true) clauses.push(`mimeType = '${FOLDER_MIME}'`);
  if (opts.folder === false) clauses.push(`mimeType != '${FOLDER_MIME}'`);
  if (opts.bon !== undefined)
    clauses.push(`appProperties has { key='${CLE_BON}' and value='${escapeDriveQuery(cleFichier(opts.bon))}' }`);
  const res = await drive.files.list({
    ...listParams(scope),
    q: clauses.join(' and '),
    fields: 'files(id,name,webViewLink)',
    pageSize: 10,
  });
  const f = res.data.files?.[0];
  return f?.id ? { id: f.id, name: f.name, webViewLink: f.webViewLink } : null;
}

/** Liste les noms des fichiers (non dossiers) d'un dossier. */
export async function listChildNames(drive: Drive, scope: DriveScope, parentId: string): Promise<Set<string>> {
  const names = new Set<string>();
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      ...listParams(scope),
      q: `'${escapeDriveQuery(parentId)}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`,
      fields: 'nextPageToken,files(name)',
      pageSize: 1000,
      pageToken,
    });
    for (const f of res.data.files ?? []) if (f.name) names.add(f.name);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return names;
}

async function creerDossier(drive: Drive, parentId: string, name: string, bon?: string): Promise<string> {
  const res = await drive.files.create({
    requestBody: {
      name,
      mimeType: FOLDER_MIME,
      parents: [parentId],
      ...(bon !== undefined ? { appProperties: { [CLE_BON]: cleFichier(bon) } } : {}),
    },
    fields: 'id',
    supportsAllDrives: true,
  });
  const id = res.data.id ?? undefined;
  if (!id) throw new Error(`Création du dossier Drive "${name}" sans ID retourné`);
  return id;
}

async function dossierActif(drive: Drive, id: string, bon?: string): Promise<boolean> {
  try {
    const res = await drive.files.get({ fileId: id, fields: 'id,trashed,appProperties', supportsAllDrives: true });
    return !res.data.trashed && (bon === undefined || res.data.appProperties?.[CLE_BON] === cleFichier(bon));
  } catch (err) {
    if (httpStatus(err) === 404) return false;
    throw err;
  }
}

/** Essais (1 s d'écart) avant d'abandonner quand un autre crée le même dossier */
const ESSAIS_VERROU = 30;

/**
 * Trouve ou crée le dossier `name` dans `parentId`. Avec `scope.verrou`, la création est
 * réservée (un seul créateur) et le dossier créé est retenu : un déclenchement concurrent
 * ou relancé le retrouve même si la recherche Drive ne le voit pas encore.
 */
export async function ensureFolder(
  drive: Drive,
  scope: DriveScope,
  parentId: string,
  rawName: string,
  /** Dossier d'un bon : seulement celui marqué pour ce bon, sinon un nouveau (même nom possible) */
  bon?: string,
): Promise<string> {
  const name = sanitizeName(rawName);
  const existing = await findChild(drive, scope, parentId, name, { folder: true, bon });
  if (existing?.id) return existing.id;
  const verrou = scope.verrou;
  if (!verrou) return creerDossier(drive, parentId, name, bon);
  const cle = bon !== undefined ? cleDossier(`bon:${bon}`, '') : cleDossier(parentId, name);
  for (let essai = 0; essai < ESSAIS_VERROU; essai++) {
    const r = await verrou.prendre(cle);
    if (r === 'occupe') {
      await verrou.attendre(1000);
      continue;
    }
    if (r !== 'pris') {
      if (await dossierActif(drive, r.id, bon)) return r.id;
      await verrou.oublier(cle); // supprimé du Drive entre-temps : on le recrée
      continue;
    }
    try {
      // Créé juste avant par un autre (la recherche Drive peut avoir un temps de retard)
      const deja = await findChild(drive, scope, parentId, name, { folder: true, bon });
      const id = deja?.id ?? (await creerDossier(drive, parentId, name, bon));
      await verrou.poser(cle, id);
      return id;
    } catch (err) {
      await verrou.oublier(cle).catch(() => undefined);
      throw err;
    }
  }
  // Erreur « transitoire » : le déclenchement est relancé plus tard
  throw Object.assign(new Error(`Dossier Drive "${name}" en cours de création ailleurs`), { code: 503 });
}

/** Trouve ou crée chaque dossier du chemin `names` sous `parentId`. Renvoie l'ID du dernier. */
export async function ensureFolderPath(
  drive: Drive,
  scope: DriveScope,
  parentId: string,
  names: string[],
): Promise<string> {
  let current = parentId;
  for (const n of names) current = await ensureFolder(drive, scope, current, n);
  return current;
}

/**
 * Place / renomme un dossier existant pour qu'il soit `name` dans `parentId`
 * (garde les fichiers déjà copiés quand le bailleur / n° / résidence change).
 * Renvoie false si le dossier n'existe plus (supprimé / à la corbeille).
 */
export async function moveFolder(
  drive: Drive,
  folderId: string,
  parentId: string,
  rawName: string,
  /** Seulement le dossier marqué pour ce bon : jamais celui d'un autre bon ni un dossier commun */
  bon?: string,
): Promise<boolean> {
  const name = sanitizeName(rawName);
  let current: drive_v3.Schema$File;
  try {
    const res = await drive.files.get({
      fileId: folderId,
      fields: 'id,name,parents,trashed,appProperties',
      supportsAllDrives: true,
    });
    current = res.data;
  } catch (err) {
    if (httpStatus(err) === 404) return false;
    throw err;
  }
  if (current.trashed) return false;
  if (bon !== undefined && current.appProperties?.[CLE_BON] !== cleFichier(bon)) return false;
  const parents = current.parents ?? [];
  const needsMove = !parents.includes(parentId);
  if (!needsMove && current.name === name) return true;
  await drive.files.update({
    fileId: folderId,
    requestBody: { name },
    addParents: needsMove ? parentId : undefined,
    removeParents: needsMove && parents.length ? parents.join(',') : undefined,
    fields: 'id',
    supportsAllDrives: true,
  });
  return true;
}

export function httpStatus(err: unknown): number | undefined {
  const e = err as { response?: { status?: number }; status?: number; code?: unknown } | null;
  const s = e?.response?.status ?? e?.status ?? (typeof e?.code === 'number' ? e.code : undefined);
  return typeof s === 'number' ? s : undefined;
}

interface UploadArgs {
  name: string;
  parentId: string;
  mimeType: string;
  body: Readable;
  /** Si fourni, remplace le contenu de ce fichier au lieu d'en créer un nouveau. */
  existingFileId?: string;
  /** Avec existingFileId : déplace aussi le fichier dans parentId s'il est ailleurs. */
  moveIfNeeded?: boolean;
  /**
   * Identifiant stable du fichier (ex. `pdf:<id du document>`), posé dans ses propriétés :
   * un nouvel essai après une copie réussie mais pas encore enregistrée retrouve le
   * fichier au lieu d'en créer un second. Avec `scope` pour la recherche.
   */
  cle?: string;
  scope?: DriveScope;
}

/** Fichier déjà copié avec cette clé (et pas à la corbeille), sinon null. */
async function fichierDeCle(drive: Drive, scope: DriveScope, cle: string): Promise<string | null> {
  const res = await drive.files.list({
    ...listParams(scope),
    q: `appProperties has { key='${CLE_FICHIER}' and value='${cleFichier(cle)}' } and trashed = false`,
    fields: 'files(id)',
    pageSize: 10,
  });
  return res.data.files?.[0]?.id ?? null;
}

/**
 * Crée (ou met à jour) un fichier Drive à partir d'un flux.
 * Si existingFileId n'existe plus (404), crée un nouveau fichier.
 */
export async function uploadFile(
  drive: Drive,
  args: UploadArgs,
  openBody?: () => Readable,
): Promise<{ id: string; url: string }> {
  if (args.existingFileId) {
    try {
      let addParents: string | undefined;
      let removeParents: string | undefined;
      if (args.moveIfNeeded) {
        const cur = await drive.files.get({ fileId: args.existingFileId, fields: 'id,parents,trashed', supportsAllDrives: true });
        if (cur.data.trashed) throw Object.assign(new Error('Fichier à la corbeille'), { response: { status: 404 } });
        const parents = cur.data.parents ?? [];
        if (!parents.includes(args.parentId)) {
          addParents = args.parentId;
          removeParents = parents.length ? parents.join(',') : undefined;
        }
      }
      const res = await drive.files.update({
        fileId: args.existingFileId,
        requestBody: { name: args.name },
        addParents,
        removeParents,
        media: { mimeType: args.mimeType, body: args.body },
        fields: 'id,webViewLink',
        supportsAllDrives: true,
      });
      const id = res.data.id ?? args.existingFileId;
      return { id, url: res.data.webViewLink ?? driveFileUrl(id) };
    } catch (err) {
      if (httpStatus(err) !== 404 || !openBody) throw err;
      // Fichier supprimé du Drive entre-temps : on le recrée (flux rouvert).
      args = { ...args, body: openBody(), existingFileId: undefined };
    }
  }
  if (args.cle) {
    const deja = await fichierDeCle(drive, args.scope ?? {}, args.cle);
    if (deja) {
      const res = await drive.files.update({
        fileId: deja,
        requestBody: { name: args.name },
        media: { mimeType: args.mimeType, body: args.body },
        fields: 'id,webViewLink',
        supportsAllDrives: true,
      });
      const id = res.data.id ?? deja;
      return { id, url: res.data.webViewLink ?? driveFileUrl(id) };
    }
  }
  const res = await drive.files.create({
    requestBody: {
      name: args.name,
      parents: [args.parentId],
      ...(args.cle ? { appProperties: { [CLE_FICHIER]: cleFichier(args.cle) } } : {}),
    },
    media: { mimeType: args.mimeType, body: args.body },
    fields: 'id,webViewLink',
    supportsAllDrives: true,
  });
  const id = res.data.id;
  if (!id) throw new Error(`Upload Drive de "${args.name}" sans ID retourné`);
  return { id, url: res.data.webViewLink ?? driveFileUrl(id) };
}

/** Met un fichier à la corbeille (ignore un fichier déjà supprimé). */
export async function trashFile(drive: Drive, fileId: string): Promise<void> {
  try {
    await drive.files.update({ fileId, requestBody: { trashed: true }, supportsAllDrives: true });
  } catch (err) {
    if (httpStatus(err) !== 404) throw err;
  }
}
