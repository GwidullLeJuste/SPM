/**
 * Appel à l'API Claude (SDK officiel) pour lire un PDF / une image.
 * Le client est injecté pour pouvoir être simulé dans les tests.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { HttpsError } from 'firebase-functions/v2/https';
import { RawExtractionSchema, type RawExtraction } from './schema';
import { SYSTEM_PROMPT, buildInstruction } from './prompt';

export const MODEL = 'claude-opus-5-5';

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export interface ClaudeInput {
  /** Contenu du fichier en base64 (sans retour à la ligne) */
  data: string;
  mimeType: 'application/pdf' | ImageMediaType;
  kind: 'bon' | 'devis';
}

/** Sous-ensemble du client utilisé ici (facilite les mocks). */
export type MessagesClient = Pick<Anthropic, 'messages'>;

export function buildContent(input: ClaudeInput): Anthropic.ContentBlockParam[] {
  const fileBlock: Anthropic.ContentBlockParam =
    input.mimeType === 'application/pdf'
      ? {
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: input.data },
        }
      : {
          type: 'image',
          source: { type: 'base64', media_type: input.mimeType, data: input.data },
        };
  // Le fichier AVANT la consigne texte.
  return [fileBlock, { type: 'text', text: buildInstruction(input.kind) }];
}

export async function extractWithClaude(
  client: MessagesClient,
  input: ClaudeInput,
): Promise<RawExtraction> {
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      output_config: {
        format: zodOutputFormat(RawExtractionSchema),
        effort: 'low',
      },
      messages: [{ role: 'user', content: buildContent(input) }],
    });
  } catch (err) {
    throw mapAnthropicError(err);
  }

  if (response.stop_reason === 'refusal') {
    throw new HttpsError(
      'internal',
      "L'analyse automatique du document a été refusée. Merci de saisir le bon manuellement.",
    );
  }
  if (response.stop_reason === 'max_tokens') {
    throw new HttpsError(
      'internal',
      "L'analyse du document a été interrompue (réponse trop longue). Merci de réessayer ou de saisir le bon manuellement.",
    );
  }
  if (!response.parsed_output) {
    throw new HttpsError(
      'internal',
      "Impossible d'interpréter le document. Merci de réessayer ou de saisir le bon manuellement.",
    );
  }
  return response.parsed_output;
}

export function mapAnthropicError(err: unknown): HttpsError {
  if (err instanceof HttpsError) return err;
  if (err instanceof Anthropic.RateLimitError) {
    return new HttpsError(
      'resource-exhausted',
      'Le service de lecture des documents est saturé. Merci de réessayer dans une minute.',
    );
  }
  if (err instanceof Anthropic.BadRequestError) {
    return new HttpsError(
      'invalid-argument',
      'Le document n\'a pas pu être lu (fichier corrompu, protégé ou trop volumineux).',
    );
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    console.error('Anthropic auth error', err.status, err.message);
    return new HttpsError(
      'internal',
      'Le service de lecture des documents est mal configuré. Contactez l\'administrateur.',
    );
  }
  if (err instanceof Anthropic.APIError) {
    console.error('Anthropic API error', err.status, err.message);
    return new HttpsError(
      'unavailable',
      'Le service de lecture des documents est momentanément indisponible. Merci de réessayer.',
    );
  }
  console.error('Unexpected extraction error', err);
  return new HttpsError('internal', "Erreur inattendue lors de l'analyse du document.");
}
