/**
 * Copie des comptes de connexion (Firebase Auth) au format de `firebase auth:import` :
 * sans elle, une base restaurée n'aurait plus personne pour s'y connecter.
 * Fonction pure, testée ; l'écriture est dans index.ts (exportComptes).
 */
import type { UserRecord } from 'firebase-admin/auth';

/** Dossier des copies dans le bucket de secours (gs://<projet>-secours-base/comptes/) */
export const DOSSIER_COMPTES = 'comptes/';

type Compte = Pick<
  UserRecord,
  | 'uid'
  | 'email'
  | 'emailVerified'
  | 'displayName'
  | 'phoneNumber'
  | 'disabled'
  | 'customClaims'
  | 'passwordHash'
  | 'passwordSalt'
  | 'providerData'
  | 'metadata'
>;

/** Un compte au format JSON de `firebase auth:import` (champs vides omis). */
export function compteAImporter(u: Compte): Record<string, unknown> {
  const c: Record<string, unknown> = { localId: u.uid };
  if (u.email) c.email = u.email;
  c.emailVerified = !!u.emailVerified;
  if (u.displayName) c.displayName = u.displayName;
  if (u.phoneNumber) c.phoneNumber = u.phoneNumber;
  if (u.disabled) c.disabled = true;
  // Rôle et droits (jeton) : remis tels quels à l'import
  if (u.customClaims && Object.keys(u.customClaims).length) c.customAttributes = JSON.stringify(u.customClaims);
  if (u.passwordHash) c.passwordHash = u.passwordHash;
  if (u.passwordSalt) c.salt = u.passwordSalt;
  const creation = Date.parse(u.metadata?.creationTime ?? '');
  if (Number.isFinite(creation)) c.createdAt = String(creation);
  const connexion = Date.parse(u.metadata?.lastSignInTime ?? '');
  if (Number.isFinite(connexion)) c.lastSignedInAt = String(connexion);
  const fournisseurs = (u.providerData ?? [])
    .filter((p) => p.providerId !== 'password')
    .map((p) => ({ providerId: p.providerId, rawId: p.uid, email: p.email, displayName: p.displayName }));
  if (fournisseurs.length) c.providerUserInfo = fournisseurs;
  return c;
}

/**
 * Fichier complet + nombre de comptes à mot de passe sans empreinte (le compte du serveur
 * n'a pas le droit de lire les empreintes : ces personnes devraient refaire leur mot de passe).
 */
export function fichierComptes(users: Compte[]): { json: string; total: number; sansEmpreinte: number } {
  const sansEmpreinte = users.filter(
    (u) => (u.providerData ?? []).some((p) => p.providerId === 'password') && !u.passwordHash,
  ).length;
  return { json: JSON.stringify({ users: users.map(compteAImporter) }), total: users.length, sansEmpreinte };
}

/** Nom horodaté (jamais deux fois le même : le bucket de secours interdit de remplacer) */
export function nomFichierComptes(d: Date): string {
  return `${DOSSIER_COMPTES}${d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}.json`;
}
