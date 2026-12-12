/**
 * Extraction automatique des champs d'un bon / devis (PDF ou photo)
 * via la Cloud Function extractDocument.
 */
import { httpsCallable } from 'firebase/functions';

import { type ExtractedFields, type ExtractRequest, FUNCTIONS } from '@/types/models';

import { functions } from './firebase';
import { guessContentType, safeFileName, uploadLocalFile } from './uploads';
import { requireUid } from './workOrders';

export interface ExtractFileInput {
  localUri: string;
  mimeType?: string | null;
  fileName?: string | null;
  kind: 'bon' | 'devis';
}

export interface ExtractFileResult {
  fields: ExtractedFields;
  /** Chemin Storage du fichier envoyé (uploads/{uid}/...), à réutiliser avec moveUploadToSource */
  uploadPath: string;
}

function extractionErrorMessage(e: unknown): string {
  const code = ((e as { code?: string })?.code ?? '').replace(/^functions\//, '');
  switch (code) {
    case 'unauthenticated':
      return 'Session expirée : veuillez vous reconnecter.';
    case 'permission-denied':
      return "Vous n'avez pas les droits pour importer un document.";
    case 'invalid-argument':
      return 'Format de fichier non pris en charge (PDF, JPEG, PNG ou HEIC).';
    case 'deadline-exceeded':
      return "La lecture du document a pris trop de temps. Réessayez ou saisissez le bon manuellement.";
    case 'unavailable':
      return 'Serveur injoignable : vérifiez la connexion internet et réessayez.';
    case 'resource-exhausted':
      return 'Trop de demandes de lecture : réessayez dans quelques minutes.';
    default:
      return "Le document n'a pas pu être lu automatiquement. Vous pouvez saisir les informations à la main.";
  }
}

/**
 * Envoie le fichier dans uploads/{uid}/{timestamp}-{fileName}, puis demande
 * l'extraction des champs. Les erreurs sont levées avec un message français.
 */
export async function extractFromFile({ localUri, mimeType, fileName, kind }: ExtractFileInput): Promise<ExtractFileResult> {
  const uid = requireUid();
  const name = safeFileName(fileName || localUri.split('/').pop() || 'document');
  const type = mimeType || guessContentType(name);
  const uploadPath = `uploads/${uid}/${Date.now()}-${name}`;

  await uploadLocalFile(localUri, uploadPath, type);

  try {
    const callable = httpsCallable<ExtractRequest, ExtractedFields>(functions, FUNCTIONS.extractDocument, {
      timeout: 120_000,
    });
    const res = await callable({ storagePath: uploadPath, mimeType: type, kind });
    return { fields: res.data ?? {}, uploadPath };
  } catch (e) {
    throw new Error(extractionErrorMessage(e), { cause: e });
  }
}
