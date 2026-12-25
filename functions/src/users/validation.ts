import { z } from 'zod';
import type { InviteRequest, UpdateUserRequest } from '../partage/models';
import { ROLES } from './roles';

const roleSchema = z.enum(ROLES, { error: 'Rôle invalide (admin, ouvrier ou secretaire).' });

const displayNameSchema = z
  .string({ error: 'Le nom est obligatoire.' })
  .trim()
  .min(2, { error: 'Le nom doit contenir au moins 2 caractères.' })
  .max(80, { error: 'Le nom est trop long (80 caractères maximum).' });

const phoneSchema = z
  .string({ error: 'Numéro de téléphone invalide.' })
  .trim()
  .max(30, { error: 'Numéro de téléphone trop long.' })
  .regex(/^[+0-9 ().-]*$/, { error: 'Numéro de téléphone invalide.' });

const uidSchema = z
  .string({ error: 'Identifiant utilisateur manquant.' })
  .trim()
  .min(1, { error: 'Identifiant utilisateur manquant.' })
  .max(128, { error: 'Identifiant utilisateur invalide.' });

const inviteSchema = z.object({
  email: z
    .string({ error: "L'adresse e-mail est obligatoire." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Adresse e-mail invalide.' })),
  displayName: displayNameSchema,
  role: roleSchema,
  phone: phoneSchema.optional(),
});

const updateSchema = z
  .object({
    uid: uidSchema,
    role: roleSchema.optional(),
    active: z.boolean({ error: 'Le champ « actif » doit être vrai ou faux.' }).optional(),
    displayName: displayNameSchema.optional(),
    /** Chaîne vide = supprimer le numéro */
    phone: phoneSchema.optional(),
    color: z
      .string({ error: 'Couleur invalide.' })
      .regex(/^#[0-9a-fA-F]{6}$/, { error: 'Couleur invalide (format #RRGGBB attendu).' })
      .optional(),
    /** Technicien avec les droits d'une secrétaire */
    droitsSecretaire: z.boolean({ error: 'Le champ « droits secrétaire » doit être vrai ou faux.' }).optional(),
    /** Patron affiché comme technicien (mêmes droits que le patron) */
    technicien: z.boolean({ error: 'Le champ « technicien » doit être vrai ou faux.' }).optional(),
    /** Patron affiché comme secrétaire (mêmes droits que le patron) */
    afficheSecretaire: z.boolean({ error: 'Le champ « affiché secrétaire » doit être vrai ou faux.' }).optional(),
    /** Option « Apple Watch » du compte */
    montreComplete: z.boolean({ error: 'Le champ « Apple Watch » doit être vrai ou faux.' }).optional(),
  })
  .refine(
    (v) =>
      v.droitsSecretaire !== undefined ||
      v.technicien !== undefined ||
      v.afficheSecretaire !== undefined ||
      v.montreComplete !== undefined ||
      v.role !== undefined ||
      v.active !== undefined ||
      v.displayName !== undefined ||
      v.phone !== undefined ||
      v.color !== undefined,
    { error: 'Aucune modification demandée.' },
  );

const resendSchema = z.object({ uid: uidSchema });

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; message: string };

/** Valide une entrée et renvoie le premier message d'erreur (en français). */
function validate<T>(schema: z.ZodType<T>, input: unknown): ValidationResult<T> {
  const res = schema.safeParse(input ?? {});
  if (res.success) return { ok: true, data: res.data };
  const issue = res.error.issues[0];
  return { ok: false, message: issue?.message || 'Données invalides.' };
}

export const parseInvite = (input: unknown): ValidationResult<InviteRequest> => validate(inviteSchema, input);
export const parseUpdate = (input: unknown): ValidationResult<UpdateUserRequest> =>
  validate(updateSchema, input);
export const parseResend = (input: unknown): ValidationResult<{ uid: string }> => validate(resendSchema, input);

/**
 * Un administrateur ne peut ni se retirer le rôle admin ni désactiver son
 * propre compte. Renvoie le message d'erreur, ou null si autorisé.
 */
export function selfUpdateViolation(callerUid: string, req: UpdateUserRequest): string | null {
  if (req.uid !== callerUid) return null;
  if (req.role !== undefined && req.role !== 'admin') {
    return 'Vous ne pouvez pas retirer votre propre rôle administrateur.';
  }
  if (req.active === false) {
    return 'Vous ne pouvez pas désactiver votre propre compte.';
  }
  return null;
}

/** Administrateur au compte actif (fiche users/{uid} relue, voir compte-actif.ts) */
export type FicheCompte = { active?: unknown; role?: unknown } | null | undefined;

/** Refus (message) ou null si l'appelant est un administrateur au compte actif. Pure, testée. */
export function refusAdmin(roleJeton: unknown, fiche: FicheCompte): string | null {
  if (roleJeton !== 'admin') return 'Action réservée aux administrateurs.';
  // Pas de fiche : premier compte créé par le script d'installation (même règle que firestore.rules)
  if (!fiche) return null;
  if (fiche.active === false) return 'Ce compte est désactivé.';
  if (fiche.role !== undefined && fiche.role !== roleJeton) return 'Action réservée aux administrateurs.';
  return null;
}
