/**
 * Administration des utilisateurs (callable, réservées au rôle admin) :
 *   inviteUser(InviteRequest)        -> { uid }
 *   updateUser(UpdateUserRequest)    -> { ok: true }
 *   resendInvite({ uid })            -> { ok: true }
 *   motDePasseTemporaire({ uid })    -> { motDePasse }   (patron, pour un autre compte)
 *   motDePasseChoisi()               -> { ok: true }     (la personne, après avoir choisi le sien)
 *   majMonEmail()                    -> { email }        (la personne, après le lien de confirmation)
 *
 * Secrets : SMTP_USER, SMTP_PASSWORD.
 * Paramètres : SMTP_HOST, SMTP_PORT, MAIL_FROM, APP_LOGIN_URL.
 */
import { randomBytes } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { AppUser, Role, UpdateUserRequest } from '../partage/models';
import { APP_LOGIN_URL, SMTP_PASSWORD, SMTP_USER } from './config';
import { buildInviteEmail } from './email';
import { motDePasseTemporaire as tirerMotDePasse, refusMotDePasseTemporaire } from './mot-de-passe';
import { sendMail } from './mailer';
import { exigerAdminActif } from './compte-actif';
import { pickUserColor } from './roles';
import { parseInvite, parseResend, parseUpdate, selfUpdateViolation, type ValidationResult } from './validation';

const USERS = 'users';
const callableOptions = { secrets: [SMTP_USER, SMTP_PASSWORD] };


function unwrap<T>(res: ValidationResult<T>): T {
  if (!res.ok) throw new HttpsError('invalid-argument', res.message);
  return res.data;
}

function authErrorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown })?.code;
  return typeof code === 'string' ? code : undefined;
}

/** Mot de passe aléatoire fort, jamais communiqué (remplacé via le lien). */
function randomPassword(): string {
  return randomBytes(32).toString('base64url') + 'aA1!';
}

async function sendInvitation(user: { email: string; displayName: string; role: Role }, reminder: boolean) {
  const link = await getAuth().generatePasswordResetLink(user.email, { url: APP_LOGIN_URL.value() });
  const content = buildInviteEmail({ ...user, link, reminder });
  await sendMail(user.email, content);
}

async function getAuthUserOrThrow(uid: string) {
  try {
    return await getAuth().getUser(uid);
  } catch (err) {
    if (authErrorCode(err) === 'auth/user-not-found') {
      throw new HttpsError('not-found', 'Utilisateur introuvable.');
    }
    throw err;
  }
}

export const inviteUser = onCall(callableOptions, async (request): Promise<{ uid: string }> => {
  const adminUid = await exigerAdminActif(request);
  const data = unwrap(parseInvite(request.data));
  const auth = getAuth();
  const db = getFirestore();

  let uid: string;
  try {
    const created = await auth.createUser({
      email: data.email,
      displayName: data.displayName,
      emailVerified: false,
      password: randomPassword(),
      disabled: false,
    });
    uid = created.uid;
  } catch (err) {
    if (authErrorCode(err) === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'Un compte existe déjà avec cette adresse e-mail.');
    }
    if (authErrorCode(err) === 'auth/invalid-email') {
      throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
    }
    logger.error('inviteUser: createUser a échoué', err);
    throw new HttpsError('internal', 'Impossible de créer le compte.');
  }

  try {
    await auth.setCustomUserClaims(uid, { role: data.role });
    const existing = await db.collection(USERS).select('color').get();
    const color = pickUserColor(existing.docs.map((d) => d.get('color') as string | undefined));
    const appUser: AppUser = {
      uid,
      email: data.email,
      displayName: data.displayName,
      role: data.role,
      color,
      active: true,
      createdAt: Date.now(),
      invitedBy: adminUid,
      ...(data.phone ? { phone: data.phone } : {}),
    };
    await db.collection(USERS).doc(uid).set(appUser);
  } catch (err) {
    logger.error('inviteUser: initialisation du compte échouée, suppression', err);
    await auth.deleteUser(uid).catch((e) => logger.error('inviteUser: rollback échoué', e));
    throw new HttpsError('internal', "Impossible d'initialiser le compte. Réessayez.");
  }

  try {
    await sendInvitation(data, false);
  } catch (err) {
    logger.error("inviteUser: envoi de l'e-mail échoué", err);
    throw new HttpsError(
      'internal',
      "Le compte a été créé mais l'e-mail d'invitation n'a pas pu être envoyé. Utilisez « Renvoyer l'invitation ».",
      { uid },
    );
  }

  logger.info('inviteUser: invitation envoyée', { uid, role: data.role, by: adminUid });
  return { uid };
});

export const resendInvite = onCall(callableOptions, async (request): Promise<{ ok: true }> => {
  await exigerAdminActif(request);
  const { uid } = unwrap(parseResend(request.data));
  const user = await getAuthUserOrThrow(uid);
  if (!user.email) {
    throw new HttpsError('failed-precondition', "Ce compte n'a pas d'adresse e-mail.");
  }
  if (user.disabled) {
    throw new HttpsError('failed-precondition', 'Ce compte est désactivé. Réactivez-le avant de renvoyer l’invitation.');
  }
  const snap = await getFirestore().collection(USERS).doc(uid).get();
  const role = ((snap.get('role') as Role | undefined) ?? (user.customClaims?.role as Role | undefined)) || 'ouvrier';
  const displayName = (snap.get('displayName') as string | undefined) || user.displayName || user.email;

  try {
    await sendInvitation({ email: user.email, displayName, role }, true);
  } catch (err) {
    logger.error("resendInvite: envoi de l'e-mail échoué", err);
    throw new HttpsError('internal', "L'e-mail d'invitation n'a pas pu être envoyé. Réessayez plus tard.");
  }
  return { ok: true };
});

export const updateUser = onCall(async (request): Promise<{ ok: true }> => {
  const adminUid = await exigerAdminActif(request);
  const req: UpdateUserRequest = unwrap(parseUpdate(request.data));
  const violation = selfUpdateViolation(adminUid, req);
  if (violation) throw new HttpsError('failed-precondition', violation);

  const auth = getAuth();
  const user = await getAuthUserOrThrow(req.uid);

  const docUpdate: Record<string, unknown> = {};
  const authUpdate: { displayName?: string; disabled?: boolean } = {};

  if (req.displayName !== undefined) {
    docUpdate.displayName = req.displayName;
    authUpdate.displayName = req.displayName;
  }
  if (req.active !== undefined) {
    docUpdate.active = req.active;
    authUpdate.disabled = !req.active;
  }
  if (req.phone !== undefined) {
    docUpdate.phone = req.phone === '' ? FieldValue.delete() : req.phone;
  }
  if (req.color !== undefined) {
    docUpdate.color = req.color.toUpperCase();
  }
  if (req.technicien !== undefined) {
    docUpdate.technicien = req.technicien ? true : FieldValue.delete();
  }
  if (req.afficheSecretaire !== undefined) {
    docUpdate.afficheSecretaire = req.afficheSecretaire ? true : FieldValue.delete();
  }
  if (req.montreComplete !== undefined) {
    docUpdate.montreComplete = req.montreComplete ? true : FieldValue.delete();
  }
  if (req.role !== undefined || req.droitsSecretaire !== undefined) {
    const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
    if (req.role !== undefined) {
      docUpdate.role = req.role;
      claims.role = req.role;
    }
    if (req.droitsSecretaire !== undefined) {
      docUpdate.droitsSecretaire = req.droitsSecretaire;
      claims.droitsSecretaire = req.droitsSecretaire;
    }
    await auth.setCustomUserClaims(req.uid, claims);
  }

  if (Object.keys(authUpdate).length > 0) {
    await auth.updateUser(req.uid, authUpdate);
  }
  // Compte désactivé, rôle ou droits changés : les sessions ouvertes sont coupées (reconnexion
  // obligatoire, avec le nouveau rôle). Les règles relisent aussi users/{uid}.active.
  const avant = user.customClaims ?? {};
  const rolesChanges =
    (req.role !== undefined && req.role !== avant.role) ||
    (req.droitsSecretaire !== undefined && !!req.droitsSecretaire !== (avant.droitsSecretaire === true));
  if (req.active === false || rolesChanges) {
    await auth.revokeRefreshTokens(req.uid);
  }
  await getFirestore().collection(USERS).doc(req.uid).set(docUpdate, { merge: true });

  logger.info('updateUser', { uid: req.uid, fields: Object.keys(docUpdate), by: adminUid });
  return { ok: true };
});

/**
 * Mot de passe oublié : un patron fabrique un mot de passe temporaire, montré une seule fois
 * à l'écran pour être donné à la personne. Ses sessions ouvertes sont coupées ; à la connexion
 * suivante, l'appli l'oblige à en choisir un nouveau. Le mot de passe n'est gardé nulle part.
 */
export const motDePasseTemporaire = onCall(async (request): Promise<{ motDePasse: string }> => {
  const adminUid = await exigerAdminActif(request);
  const { uid } = unwrap(parseResend(request.data));
  const user = await getAuthUserOrThrow(uid);
  const refus = refusMotDePasseTemporaire(adminUid, uid, user.disabled, user.customClaims ?? {});
  if (refus) throw new HttpsError('failed-precondition', refus);
  // Jamais de fiche créée ici : seul un compte de l'équipe en a une
  const fiche = getFirestore().collection(USERS).doc(uid);
  if (!(await fiche.get()).exists) throw new HttpsError('failed-precondition', "Ce compte ne fait pas partie de l'équipe.");

  const motDePasse = tirerMotDePasse();
  const auth = getAuth();
  await auth.updateUser(uid, { password: motDePasse });
  await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), mdpTemporaire: true });
  await auth.revokeRefreshTokens(uid);
  await fiche.update({ mdpTemporaire: true, mdpTemporaireLe: Date.now(), mdpTemporairePar: adminUid });

  logger.info('motDePasseTemporaire', { uid, by: adminUid });
  return { motDePasse };
});

/** La personne a remplacé son mot de passe temporaire : on retire l'obligation. */
export const motDePasseChoisi = onCall(async (request): Promise<{ ok: true }> => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
  const uid = request.auth.uid;
  const user = await getAuthUserOrThrow(uid);
  // Le mot de passe doit avoir été changé après le temporaire (connexion récente avec le nouveau)
  const snap = await getFirestore().collection(USERS).doc(uid).get();
  // Jamais de fiche créée ici : seul un compte de l'équipe (créé par « Équipe ») en a une
  if (!snap.exists) throw new HttpsError('permission-denied', "Ce compte ne fait pas partie de l'équipe.");
  const donneLe = (snap.get('mdpTemporaireLe') as number | undefined) ?? 0;
  const changeLe = user.tokensValidAfterTime ? Date.parse(user.tokensValidAfterTime) : 0;
  if (snap.get('mdpTemporaire') === true && changeLe <= donneLe) {
    throw new HttpsError('failed-precondition', 'Choisissez d’abord votre nouveau mot de passe.');
  }
  const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
  delete claims.mdpTemporaire;
  await getAuth().setCustomUserClaims(uid, claims);
  await snap.ref.update({
    mdpTemporaire: FieldValue.delete(),
    mdpTemporaireLe: FieldValue.delete(),
    mdpTemporairePar: FieldValue.delete(),
  });
  return { ok: true };
});

/**
 * Nouvelle adresse mail confirmée (lien reçu à la nouvelle adresse) : recopiée dans la fiche
 * users/{uid}. L'adresse vient du compte Firebase, jamais de l'appli.
 */
export const majMonEmail = onCall(async (request): Promise<{ email: string }> => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
  const user = await getAuthUserOrThrow(request.auth.uid);
  if (!user.email) throw new HttpsError('failed-precondition', "Ce compte n'a pas d'adresse e-mail.");
  const email = user.email.toLowerCase();
  // update (pas set) : un compte sans fiche ne s'en crée pas une (il apparaîtrait dans l'équipe)
  const fiche = getFirestore().collection(USERS).doc(user.uid);
  if (!(await fiche.get()).exists) throw new HttpsError('permission-denied', "Ce compte ne fait pas partie de l'équipe.");
  await fiche.update({ email });
  logger.info('majMonEmail', { uid: user.uid });
  return { email };
});
