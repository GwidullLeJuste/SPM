/**
 * MODE DÉMO — remplace services/extraction.ts : aucune lecture automatique,
 * le fichier est seulement conservé et les champs sont à saisir à la main.
 */
import type { ExtractedFields } from '@/types/models';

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
  uploadPath: string;
}

export async function extractFromFile({ localUri, mimeType, fileName }: ExtractFileInput): Promise<ExtractFileResult> {
  const uid = requireUid();
  const name = safeFileName(fileName || localUri.split('/').pop() || 'document');
  const uploadPath = `uploads/${uid}/${Date.now()}-${name}`;
  await uploadLocalFile(localUri, uploadPath, mimeType || guessContentType(name));
  return {
    fields: {
      confidence: 0,
      warnings: ['Mode démo : lecture automatique désactivée, complétez les champs à la main.'],
    },
    uploadPath,
  };
}
