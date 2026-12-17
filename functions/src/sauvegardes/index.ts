/**
 * État des sauvegardes pour l'écran « Sauvegardes » (callable, réservée au rôle admin) :
 *   etatSauvegardes({}) -> EtatSauvegardes
 *
 * Lit chez Google ce que scripts/sauvegardes.sh a mis en place : sauvegardes de la base,
 * retour à la minute, corbeille des fichiers, copies de secours (Pays-Bas), compte rendu de
 * la copie chiffrée au bureau (sauvegarde-locale/) et dernier essai de restauration.
 * Chaque lecture est indépendante : une qui échoue donne une ligne grise, pas une erreur.
 * Droits du compte du serveur : voir scripts/sauvegardes.sh (étape 9).
 */
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { logger } from 'firebase-functions/v2';
import { getStorage } from 'firebase-admin/storage';
import { google } from 'googleapis';
import type { EtatSauvegardes } from '../partage/models';
import { evaluerSauvegardes, plusRecent, type EtatBrut } from './etat';
import { fichierComptes, nomFichierComptes } from './comptes';

const TACHE_FICHIERS = 'transferJobs/secours-fichiers-quotidien';

function projet(): string {
  const id = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT;
  if (!id) throw new Error('Identifiant du projet inconnu');
  return id;
}

const auth = () => new google.auth.GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

/** Exécute une lecture ; en cas d'échec, note l'erreur et rend `undefined` (ligne grise). */
async function lire<T>(nom: string, f: () => Promise<T>): Promise<T | undefined> {
  try {
    return await f();
  } catch (err) {
    logger.warn(`etatSauvegardes : lecture « ${nom} » impossible`, { err: String(err) });
    return undefined;
  }
}

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : null);

async function dernierJson<T>(prefixe: string): Promise<T | null> {
  const bucket = getStorage().bucket();
  const [fichiers] = await bucket.getFiles({ prefix: prefixe });
  const nom = plusRecent(fichiers.map((f) => f.name));
  if (!nom) return null;
  const [contenu] = await bucket.file(nom).download();
  return JSON.parse(contenu.toString('utf8')) as T;
}

export async function lireEtatBrut(): Promise<EtatBrut> {
  const p = projet();
  const firestore = google.firestore({ version: 'v1', auth: auth() });
  const transfert = google.storagetransfer({ version: 'v1', auth: auth() });

  const [derniereSauvegardeBase, pitr, corbeilleJours, dernierExportSecours, copieFichiersSecours, copieBureau, essai] =
    await Promise.all([
      lire('sauvegardes de la base', async () => {
        const res = await firestore.projects.locations.backups.list({ parent: `projects/${p}/locations/-` });
        const dates = (res.data.backups ?? [])
          .filter((b) => b.state === 'READY' && b.database?.endsWith('/databases/(default)'))
          .map((b) => ms(b.snapshotTime) ?? 0);
        return dates.length ? Math.max(...dates) : null;
      }),
      lire('retour à la minute', async () => {
        const res = await firestore.projects.databases.get({ name: `projects/${p}/databases/(default)` });
        return res.data.pointInTimeRecoveryEnablement === 'POINT_IN_TIME_RECOVERY_ENABLED';
      }),
      lire('corbeille des fichiers', async () => {
        const [meta] = await getStorage().bucket().getMetadata();
        const secondes = Number(meta.softDeletePolicy?.retentionDurationSeconds ?? 0);
        return secondes ? Math.round(secondes / 86400) : null;
      }),
      lire('export de secours', async () => {
        const [fichiers] = await getStorage()
          .bucket(`${p}-secours-base`)
          .getFiles({ matchGlob: '**.overall_export_metadata' });
        const dates = fichiers.map((f) => ms(f.metadata.updated as string | undefined) ?? 0);
        return dates.length ? Math.max(...dates) : null;
      }),
      lire('copie de secours des fichiers', async () => {
        const job = await transfert.transferJobs.get({ jobName: TACHE_FICHIERS, projectId: p });
        const op = job.data.latestOperationName;
        if (!op) return null;
        const res = await transfert.transferOperations.get({ name: op });
        const meta = (res.data.metadata ?? {}) as { status?: string; endTime?: string };
        return { fin: ms(meta.endTime), statut: meta.status ?? 'INCONNU' };
      }),
      lire('copie au bureau', async () => {
        const cr = await dernierJson<{ fin: string; etat: 'ok' | 'partiel' | 'echec'; destinations?: { etat: string; message?: string }[] }>(
          'sauvegardes/copie-locale/',
        );
        return cr ? { fin: Date.parse(cr.fin), etat: cr.etat, destinations: cr.destinations ?? [] } : null;
      }),
      lire('essai de restauration', async () => {
        const e = await dernierJson<{ date: string; resultat: 'ok' | 'echec' }>('sauvegardes/essais/');
        return e ? { date: Date.parse(e.date), resultat: e.resultat } : null;
      }),
    ]);

  return {
    derniereSauvegardeBase,
    pitr,
    corbeilleJours,
    dernierExportSecours,
    copieFichiersSecours,
    copieBureau,
    essai,
  };
}

export const etatSauvegardes = onCall(async (request): Promise<EtatSauvegardes> => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
  if (request.auth.token.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Écran réservé au patron.');
  }
  return evaluerSauvegardes(await lireEtatBrut(), Date.now());
});

/**
 * Chaque nuit à 1 h 45 : copie des comptes de connexion (Firebase Auth, avec les empreintes
 * des mots de passe) dans le bucket de secours des Pays-Bas (comptes/<date>.json, gardée
 * 30 jours, ineffaçable avant). La copie du bureau (sauvegarde-locale/) la recopie, chiffrée.
 * Remise en place : `firebase auth:import` (docs/SAUVEGARDES.md).
 * Droits : voir scripts/sauvegardes.sh (étape 9).
 */
export const exportComptes = onSchedule(
  { schedule: '45 1 * * *', timeZone: 'Europe/Paris', retryCount: 2 },
  async () => {
    const users: UserRecord[] = [];
    let page: string | undefined;
    do {
      const res = await getAuth().listUsers(1000, page);
      users.push(...res.users);
      page = res.pageToken;
    } while (page);
    const { json, total, sansEmpreinte } = fichierComptes(users);
    await getStorage()
      .bucket(`${projet()}-secours-base`)
      .file(nomFichierComptes(new Date()))
      .save(json, { contentType: 'application/json', resumable: false });
    if (sansEmpreinte)
      logger.warn('exportComptes : empreintes des mots de passe non lues (droit manquant)', { sansEmpreinte });
    logger.info('exportComptes', { total });
  },
);
