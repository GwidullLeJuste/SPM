/**
 * Création du PREMIER administrateur SPM Bons (script à lancer une seule fois).
 *
 * Les fonctions inviteUser / updateUser exigent un appelant admin : ce script
 * permet d'en créer un sans passer par l'application.
 *
 * Prérequis :
 *   1. gcloud auth application-default login   (Application Default Credentials,
 *      avec un compte ayant les droits Firebase Auth + Firestore sur le projet)
 *   2. Indiquer le projet : variable GOOGLE_CLOUD_PROJECT (ou option --project).
 *
 * Utilisation (depuis le dossier functions/) :
 *   GOOGLE_CLOUD_PROJECT=<id-projet> npx -y tsx scripts/bootstrap-admin.ts <email> "<Nom>"
 *   npx -y tsx scripts/bootstrap-admin.ts <email> "<Nom>" --project <id-projet>
 *   Ajouter --technicien pour un patron qui travaille sur le terrain : mêmes droits que le
 *   patron, mais affiché « Technicien » dans l'appli.
 *
 * Effet :
 *   - crée le compte Firebase Auth, ou réutilise celui d'une personne de l'équipe (mot de passe
 *     remplacé, sessions coupées) ; un compte créé hors de l'appli est refusé (à supprimer),
 *   - pose le custom claim { role: 'admin' } et réactive le compte si besoin,
 *   - écrit / met à jour le document users/{uid},
 *   - affiche un lien pour choisir le mot de passe (valable 1 heure).
 */
import { randomBytes } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { AppUser } from '../src/partage/models';
import { pickUserColor } from '../src/users/roles';

function usage(msg?: string): never {
  if (msg) console.error(`Erreur : ${msg}\n`);
  console.error('Utilisation : npx -y tsx scripts/bootstrap-admin.ts <email> "<Nom>" [--project <id-projet>] [--technicien]');
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  let projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
  const i = args.indexOf('--project');
  if (i >= 0) {
    projectId = args[i + 1];
    args.splice(i, 2);
  }
  const t = args.indexOf('--technicien');
  const technicien = t >= 0;
  if (technicien) args.splice(t, 1);
  const [rawEmail, rawName] = args;
  if (!rawEmail || !rawName) usage();
  if (!projectId) usage('projet non indiqué (GOOGLE_CLOUD_PROJECT ou --project).');
  const email = rawEmail.trim().toLowerCase();
  const displayName = rawName.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) usage(`adresse e-mail invalide : ${rawEmail}`);

  initializeApp({ credential: applicationDefault(), projectId });
  const auth = getAuth();
  const db = getFirestore();

  let user;
  try {
    user = await auth.getUserByEmail(email);
    console.log(`Compte existant trouvé : ${user.uid}`);
    // Compte créé hors de l'appli (inscription libre ?) : on ne sait pas qui l'a créé ni quels
    // moyens de connexion il porte (téléphone, Google, second facteur). Jamais promu : à supprimer.
    const fiche = await db.collection('users').doc(user.uid).get();
    if (!fiche.exists && !user.customClaims?.role) {
      usage(
        `le compte ${email} existe déjà mais n'a pas été créé par l'appli. Supprimez-le dans la ` +
          'console Firebase (Authentication → Utilisateurs), puis relancez ce script.',
      );
    }
    // Compte de l'équipe : nouveau mot de passe inconnu et sessions coupées, seul le lien
    // ci-dessous permet d'entrer.
    await auth.updateUser(user.uid, { disabled: false, password: randomBytes(32).toString('base64url') + 'aA1!' });
    await auth.revokeRefreshTokens(user.uid);
  } catch (err) {
    if ((err as { code?: string }).code !== 'auth/user-not-found') throw err;
    user = await auth.createUser({
      email,
      displayName,
      emailVerified: false,
      password: randomBytes(32).toString('base64url') + 'aA1!',
    });
    console.log(`Compte créé : ${user.uid}`);
  }

  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), role: 'admin' });

  const ref = db.collection('users').doc(user.uid);
  const snap = await ref.get();
  if (snap.exists) {
    await ref.set(
      { role: 'admin', active: true, email, ...(technicien ? { technicien: true } : {}) },
      { merge: true },
    );
  } else {
    const all = await db.collection('users').select('color').get();
    const doc: AppUser = {
      uid: user.uid,
      email,
      displayName,
      role: 'admin',
      color: pickUserColor(all.docs.map((d) => d.get('color') as string | undefined)),
      active: true,
      createdAt: Date.now(),
      ...(technicien ? { technicien: true } : {}),
    };
    await ref.set(doc);
  }
  console.log(
    `Rôle admin attribué à ${email} (users/${user.uid})${technicien ? ', affiché « Technicien »' : ''}.`,
  );

  const url = process.env.APP_LOGIN_URL || 'https://spm-bons.web.app';
  const link = await auth.generatePasswordResetLink(email, { url });
  console.log('\nLien pour choisir le mot de passe (valable 1 heure) :\n' + link);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
