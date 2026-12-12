/**
 * MODE DÉMO — remplace services/uploads.ts. Rien n'est envoyé : le chemin « Storage »
 * est associé à l'URI locale (file://, blob:, data:) que getDownloadUrl renvoie.
 */
import { getState, mutate, ready } from './store';

export function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.]+/, '');
  return cleaned || 'fichier';
}

export async function readLocalFile(localUri: string): Promise<Blob> {
  const res = await fetch(localUri);
  if (!res.ok && res.status !== 0) throw new Error('Impossible de lire le fichier sur le téléphone.');
  return res.blob();
}

const MAX_INLINE = 1_500_000; // au-delà, pas de copie en data URI (limite localStorage)

function blobToDataUri(blob: Blob): Promise<string | null> {
  if (blob.size > MAX_INLINE || typeof FileReader === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

async function remember(storagePath: string, uri: string): Promise<string> {
  await mutate((s) => {
    s.files[storagePath] = uri;
  });
  return storagePath;
}

export async function uploadLocalFile(localUri: string, storagePath: string, _contentType: string): Promise<string> {
  let uri = localUri;
  // Sur le web, une URL blob: ne survit pas au rechargement : copie en data URI si petit.
  if (localUri.startsWith('blob:')) {
    try {
      uri = (await blobToDataUri(await readLocalFile(localUri))) ?? localUri;
    } catch {
      // on garde l'URI d'origine
    }
  }
  return remember(storagePath, uri);
}

export async function uploadBlob(blob: Blob, storagePath: string, _contentType: string): Promise<string> {
  let uri = await blobToDataUri(blob);
  if (!uri && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') uri = URL.createObjectURL(blob);
  return remember(storagePath, uri ?? '');
}

/** Fichier de démonstration affiché quand aucun fichier réel n'existe. */
function placeholder(path: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="100%" height="100%" fill="#f4f4f5"/><text x="50%" y="45%" font-family="sans-serif" font-size="28" text-anchor="middle" fill="#52525b">Document de démonstration</text><text x="50%" y="52%" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#71717a">${path.replace(/[<>&]/g, '')}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function getDownloadUrl(path: string): Promise<string> {
  await ready;
  const uri = getState().files[path];
  if (uri) return uri;
  if (/^(file|content|blob|data|https?):/.test(path)) return path;
  // PDF de l'annuaire servis avec la démo
  if (path.startsWith('annuaire/')) return `${(globalThis as { __B?: string }).__B ?? '/'}${path}`;
  return placeholder(path);
}

export async function moveUploadToSource(
  uploadPath: string,
  workOrderId: string,
  fileName: string,
  localUri?: string,
): Promise<string> {
  await ready;
  const dest = `sources/${workOrderId}/${safeFileName(fileName)}`;
  const uri = getState().files[uploadPath] ?? localUri ?? '';
  return remember(dest, uri);
}

export function guessContentType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'png':
      return 'image/png';
    case 'heic':
      return 'image/heic';
    case 'webp':
      return 'image/webp';
    default:
      return 'image/jpeg';
  }
}
