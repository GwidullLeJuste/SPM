/**
 * Schémas zod de l'extraction : requête entrante (ExtractRequest) et sortie
 * structurée demandée à Claude (avant post-traitement).
 */
import { z } from 'zod';

export const SUPPORTED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
] as const;

/** Validation de ExtractRequest (cf. shared/models.ts) */
export const ExtractRequestSchema = z.object({
  storagePath: z.string().min(1).max(1024),
  mimeType: z
    .string()
    .transform((s) => s.trim().toLowerCase())
    .pipe(z.enum(SUPPORTED_MIME_TYPES)),
  kind: z.enum(['bon', 'devis']),
});

export type ExtractRequestInput = z.infer<typeof ExtractRequestSchema>;

/**
 * Sortie brute du modèle. Tous les champs sont obligatoires mais "nullable" :
 * null = information absente du document (jamais inventée).
 * Pas de contraintes min/max (non supportées par les sorties structurées) :
 * les bornes sont appliquées au post-traitement.
 */
export const RawExtractionSchema = z.object({
  numeroBon: z.string().nullable(),
  bailleur: z.string().nullable(),
  residence: z.string().nullable(),
  adresse: z.object({
    rue: z.string().nullable(),
    codePostal: z.string().nullable(),
    ville: z.string().nullable(),
  }),
  lieuType: z.enum(['logement_occupe', 'logement_vide', 'parties_communes']).nullable(),
  locataire: z
    .object({
      nom: z.string().nullable(),
      telephone: z.string().nullable(),
    })
    .nullable(),
  objet: z.string().nullable(),
  dateEmission: z.string().nullable(),
  delaiJours: z.number().nullable(),
  delaiTexte: z.string().nullable(),
  dateEcheance: z.string().nullable(),
  confidence: z.number(),
  warnings: z.array(z.string()),
});

export type RawExtraction = z.infer<typeof RawExtractionSchema>;
