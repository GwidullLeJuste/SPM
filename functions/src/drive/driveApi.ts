/**
 * Accès Google Drive (Drive partagé) — fonctions prenant un client `drive_v3.Drive`
 * en paramètre pour pouvoir être testées avec un faux client.
 */
import type { drive_v3 } from 'googleapis';
import type { Readable } from 'stream';
import { FOLDER_MIME, driveFileUrl, escapeDriveQuery, sanitizeName } from './naming';

export type Drive = drive_v3.Drive;

/** Contexte de recherche (corpora) : Drive partagé si la racine en fait partie. */
export interface DriveScope {
  driveId?: string;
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

export interface DriveFileRef {
  id: string;
  name?: string | null;
  webViewLink?: string | null;
}

/** Cherche un fichier / dossier par nom exact dans un dossier parent. */
export async function findChild(
  drive: Drive,
  scope: DriveScope,
  parentId: string,
  name: string,
  opts: { folder?: boolean } = {},
): Promise<DriveFileRef | null> {
  const clauses = [
    `'${escapeDriveQuery(parentId)}' in parents`,
    `name = '${escapeDriveQuery(name)}'`,
    'trashed = false',
  ];
  if (opts.folder === true) clauses.push(`mimeType = '${FOLDER_MIME}'`);
  if (opts.folder === false) clauses.push(`mimeType != '${FOLDER_MIME}'`);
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

/** Trouve ou crée le dossier `name` dans `parentId`. */
export async function ensureFolder(drive: Drive, scope: DriveScope, parentId: string, rawName: string): Promise<string> {
  const name = sanitizeName(rawName);
  const existing = await findChild(drive, scope, parentId, name, { folder: true });
  let id = existing?.id;
  if (!id) {
    const res = await drive.files.create({
      requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
      fields: 'id',
      supportsAllDrives: true,
    });
    id = res.data.id ?? undefined;
    if (!id) throw new Error(`Création du dossier Drive "${name}" sans ID retourné`);
  }
  return id;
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
export async function moveFolder(drive: Drive, folderId: string, parentId: string, rawName: string): Promise<boolean> {
  const name = sanitizeName(rawName);
  let current: drive_v3.Schema$File;
  try {
    const res = await drive.files.get({ fileId: folderId, fields: 'id,name,parents,trashed', supportsAllDrives: true });
    current = res.data;
  } catch (err) {
    if (httpStatus(err) === 404) return false;
    throw err;
  }
  if (current.trashed) return false;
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

export interface UploadArgs {
  name: string;
  parentId: string;
  mimeType: string;
  body: Readable;
  /** Si fourni, remplace le contenu de ce fichier au lieu d'en créer un nouveau. */
  existingFileId?: string;
  /** Avec existingFileId : déplace aussi le fichier dans parentId s'il est ailleurs. */
  moveIfNeeded?: boolean;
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
  const res = await drive.files.create({
    requestBody: { name: args.name, parents: [args.parentId] },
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
