/**
 * Cloud Function callable `extractDocument` : (ExtractRequest) => ExtractedFields
 *
 * Lit un PDF / une photo préalablement uploadé dans uploads/{uid}/..., l'envoie
 * à Claude (sortie structurée), puis normalise le résultat. Le fichier
 * temporaire est conservé : l'app le déplace ensuite dans sources/.
 */
import Anthropic from '@anthropic-ai/sdk';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getStorage } from 'firebase-admin/storage';
import type { ExtractedFields } from '../shared/models';
import { ExtractRequestSchema } from './schema';
import { extractWithClaude, type ClaudeInput } from './claude';
import { toExtractedFields } from './normalize';

const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ALLOWED_ROLES = ['admin', 'ouvrier'];

/** Vérifie que le chemin appartient bien à l'utilisateur (pas de traversée). */
export function isOwnUploadPath(storagePath: string, uid: string): boolean {
  const prefix = `uploads/${uid}/`;
  return (
    storagePath.startsWith(prefix) &&
    storagePath.length > prefix.length &&
    !storagePath.split('/').some((seg) => seg === '..' || seg === '.')
  );
}

export const extractDocument = onCall(
  {
    secrets: [ANTHROPIC_API_KEY],
    timeoutSeconds: 120,
    memory: '1GiB',
  },
  async (request): Promise<ExtractedFields> => {
    const auth = request.auth;
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
    }
    const role = auth.token.role;
    if (typeof role !== 'string' || !ALLOWED_ROLES.includes(role)) {
      throw new HttpsError('permission-denied', "Vous n'avez pas les droits pour analyser un document.");
    }

    const parsed = ExtractRequestSchema.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError('invalid-argument', 'Requête invalide (chemin, type de fichier ou nature du document).');
    }
    const { storagePath, mimeType, kind } = parsed.data;

    if (!isOwnUploadPath(storagePath, auth.uid)) {
      throw new HttpsError('permission-denied', "Ce fichier n'est pas accessible.");
    }
    if (mimeType === 'image/heic') {
      throw new HttpsError(
        'invalid-argument',
        "Le format HEIC n'est pas pris en charge. Merci d'envoyer la photo en JPEG.",
      );
    }

    const file = getStorage().bucket().file(storagePath);
    const [exists] = await file.exists();
    if (!exists) {
      throw new HttpsError('not-found', 'Fichier introuvable. Merci de le renvoyer.');
    }
    const [metadata] = await file.getMetadata();
    if (Number(metadata.size ?? 0) > MAX_FILE_BYTES) {
      throw new HttpsError('invalid-argument', 'Fichier trop volumineux (20 Mo maximum).');
    }
    const [buffer] = await file.download();
    if (buffer.length > MAX_FILE_BYTES) {
      throw new HttpsError('invalid-argument', 'Fichier trop volumineux (20 Mo maximum).');
    }
    if (buffer.length === 0) {
      throw new HttpsError('invalid-argument', 'Le fichier est vide.');
    }

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value(), timeout: 100_000 });
    const raw = await extractWithClaude(client, {
      data: buffer.toString('base64'),
      mimeType: mimeType as ClaudeInput['mimeType'],
      kind,
    });
    return toExtractedFields(raw);
  },
);
