/**
 * Chemins Storage écrits par l'appli dans les documents (photos, PDF, tickets).
 * Le serveur (Admin SDK) les lit sans passer par les règles Storage : il ne suit
 * qu'un chemin rangé sous le dossier du document lui-même, jamais « .. » ni un
 * autre dossier (sinon un document piégé ferait lire n'importe quel fichier).
 */

/** Longueur max d'un chemin accepté */
const LONGUEUR_MAX = 500;

/** Identifiant Firestore utilisable dans un chemin (pas de « / », pas « . » / « .. ») */
function idSur(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 200 && !/[/\\]/.test(id) && id !== '.' && id !== '..';
}

/** Document `collection/id`, ou null si l'id reçu sortirait de la collection (« a/versions/b », « .. ») */
export function docDe(collection: string, id: unknown): string | null {
  return idSur(id) ? `${collection}/${id}` : null;
}

/** Chemin sous `prefixe` (qui finit par « / »), sans segment vide, « . » ni « .. » */
export function cheminSous(path: unknown, prefixe: string): path is string {
  if (typeof path !== 'string' || path.length > LONGUEUR_MAX) return false;
  if (!path.startsWith(prefixe) || path.length === prefixe.length) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(path)) return false;
  return path.split('/').every((s) => s !== '' && s !== '.' && s !== '..');
}

/** Photo ou PDF d'une attestation / d'un devis : reports/{id}/… */
export function cheminDuDocument(path: unknown, reportId: string): path is string {
  return idSur(reportId) && cheminSous(path, `reports/${reportId}/`);
}

/** Fichier d'origine d'un bon : sources/{id}/… */
export function cheminDuBon(path: unknown, workOrderId: string): path is string {
  return idSur(workOrderId) && cheminSous(path, `sources/${workOrderId}/`);
}

/** Ticket d'une note de frais : expenses/{auteur}/{id}/… */
export function cheminDeLaNote(path: unknown, authorId: unknown, expenseId: string): path is string {
  return idSur(authorId) && idSur(expenseId) && cheminSous(path, `expenses/${authorId}/${expenseId}/`);
}
