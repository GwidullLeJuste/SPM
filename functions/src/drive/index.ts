/**
 * Synchronisation Google Drive + Google Sheet "Suivi SPM".
 *
 *  - onWorkOrderWritten : dossier `<Bailleur>/<Année>/<N°Bon> - <Résidence> - <Ville>/`
 *    (+ Photos/), copie du fichier d'origine `BT_<N°Bon>.<ext>`, ligne du Suivi.
 *  - onReportWritten : copie du PDF (attestation / devis) et des photos, lien dans le Suivi.
 *  - onExpenseWritten : copie des tickets dans `Notes de frais/<Année>/<MM - Mois>/`,
 *    ligne dans l'onglet "Frais" du Suivi.
 *
 * Authentification : compte de service par défaut des Cloud Functions. Le dossier
 * racine (dans un Drive partagé) et la Google Sheet doivent être partagés avec lui.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import type { CloudEvent } from 'firebase-functions/v2';
import { defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { google } from 'googleapis';
import { isTransientError } from './naming';
import {
  ExpenseData,
  ReportData,
  StoredFile,
  SyncDeps,
  WorkOrderData,
  syncExpense,
  syncReport,
  syncReportFile,
  syncWorkOrder,
} from './sync';
import type { VerrouDossiers } from './driveApi';

export const DRIVE_ROOT_FOLDER_ID = defineString('DRIVE_ROOT_FOLDER_ID', {
  description: 'ID du dossier racine "SPM Interventions" (Drive partagé, partagé avec le compte de service)',
});
export const SUIVI_SHEET_ID = defineString('SUIVI_SHEET_ID', {
  default: '',
  description: 'ID de la Google Sheet "Suivi SPM" (vide = pas de suivi)',
});

const SCOPES = ['https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/spreadsheets'];

/** Au-delà, un événement relancé (retry) est abandonné pour éviter les boucles sans fin. */
const MAX_EVENT_AGE_MS = 6 * 60 * 60 * 1000;

let googleClients: Pick<SyncDeps, 'drive' | 'sheets'> | undefined;
function clients(): Pick<SyncDeps, 'drive' | 'sheets'> {
  if (!googleClients) {
    const auth = new google.auth.GoogleAuth({ scopes: SCOPES });
    googleClients = {
      drive: google.drive({ version: 'v3', auth }),
      sheets: google.sheets({ version: 'v4', auth }),
    };
  }
  return googleClients;
}

function storedFile(path: string): StoredFile {
  const file = getStorage().bucket().file(path);
  return {
    async metadata() {
      try {
        const [meta] = await file.getMetadata();
        return { contentType: meta.contentType, md5Hash: meta.md5Hash };
      } catch (err) {
        if ((err as { code?: unknown }).code === 404) return null;
        throw err;
      }
    },
    open() {
      return file.createReadStream();
    },
  };
}

/** Réservations des créations de dossiers Drive (fermée aux règles, serveur seul) */
const VERROUS = 'driveVerrous';
/** Réservation abandonnée (fonction arrêtée en cours de création) : reprise après 2 min */
const VERROU_PERIME_MS = 2 * 60 * 1000;

function verrouFirestore(): VerrouDossiers {
  const db = getFirestore();
  const ref = (cle: string) => db.collection(VERROUS).doc(cle);
  return {
    prendre: (cle) =>
      db.runTransaction(async (tx) => {
        const d = (await tx.get(ref(cle))).data() as { id?: string; depuis?: number } | undefined;
        if (d?.id) return { id: d.id };
        if (d?.depuis && Date.now() - d.depuis < VERROU_PERIME_MS) return 'occupe' as const;
        tx.set(ref(cle), { depuis: Date.now() });
        return 'pris' as const;
      }),
    poser: async (cle, id) => {
      await ref(cle).set({ id, le: Date.now() });
    },
    oublier: async (cle) => {
      await ref(cle).delete();
    },
    attendre: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

let driveAbsentSignale = false;

function buildDeps(): SyncDeps | null {
  const rootFolderId = DRIVE_ROOT_FOLDER_ID.value().trim();
  if (!rootFolderId) {
    // Une seule fois par instance : sans Drive, chaque écriture le dirait sinon
    if (!driveAbsentSignale) {
      driveAbsentSignale = true;
      logger.warn('Paramètre DRIVE_ROOT_FOLDER_ID non configuré : synchronisation Drive désactivée');
    }
    return null;
  }
  const db = getFirestore();
  return {
    ...clients(),
    rootFolderId,
    sheetId: SUIVI_SHEET_ID.value().trim(),
    file: storedFile,
    verrou: verrouFirestore(),
    async getWorkOrder(id) {
      const snap = await db.collection('workOrders').doc(id).get();
      return snap.exists ? (snap.data() as WorkOrderData) : null;
    },
    async updateWorkOrder(id, data) {
      // N'écrit que des champs serveur (ignorés par la détection de changements).
      await db.collection('workOrders').doc(id).update({ ...data });
    },
    async updateReport(id, data) {
      await db.collection('reports').doc(id).update({ ...data });
    },
    async updateExpense(id, data) {
      await db.collection('expenses').doc(id).update({ ...data });
    },
    async userNames(uids) {
      const unique = [...new Set(uids.filter((u) => typeof u === 'string' && u))];
      if (!unique.length) return [];
      const snaps = await db.getAll(...unique.map((u) => db.collection('users').doc(u)));
      const byUid = new Map<string, string>();
      for (const s of snaps) {
        const name = s.exists ? (s.get('displayName') as string | undefined) : undefined;
        byUid.set(s.id, name?.trim() || s.id);
      }
      return unique.map((u) => byUid.get(u) ?? u);
    },
    log: {
      info: (msg, data) => logger.info(msg, data),
      warn: (msg, data) => logger.warn(msg, data),
      error: (msg, data) => logger.error(msg, data),
    },
  };
}

/**
 * Exécute un traitement en isolant les erreurs : les erreurs transitoires
 * (quota, 5xx, réseau) sont relancées pour que Cloud Functions réessaie ;
 * les autres sont journalisées sans relance (pas de boucle de crash).
 */
async function runSafely(
  name: string,
  event: CloudEvent<unknown>,
  ctx: Record<string, unknown>,
  fn: () => Promise<unknown>,
): Promise<void> {
  const age = Date.now() - Date.parse(event.time);
  if (Number.isFinite(age) && age > MAX_EVENT_AGE_MS) {
    logger.error(`${name} : événement trop ancien, abandon`, { ...ctx, eventId: event.id, eventTime: event.time });
    return;
  }
  try {
    const result = await fn();
    logger.debug(`${name} terminé`, { ...ctx, result });
  } catch (err) {
    const info = {
      ...ctx,
      eventId: event.id,
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    };
    if (isTransientError(err)) {
      logger.warn(`${name} : erreur transitoire, nouvel essai`, info);
      throw err;
    }
    logger.error(`${name} : échec (non relancé)`, info);
  }
}

const TRIGGER_OPTS = { retry: true, timeoutSeconds: 300, memory: '512MiB' as const };

export const onWorkOrderWritten = onDocumentWritten(
  { ...TRIGGER_OPTS, document: 'workOrders/{id}' },
  async (event) => {
    const id = event.params.id;
    await runSafely('onWorkOrderWritten', event, { workOrderId: id }, async () => {
      const deps = buildDeps();
      if (!deps) return 'disabled';
      const before = event.data?.before?.exists ? (event.data.before.data() as WorkOrderData) : null;
      const after = event.data?.after?.exists ? (event.data.after.data() as WorkOrderData) : null;
      return syncWorkOrder(deps, id, before, after);
    });
  },
);

export const onReportWritten = onDocumentWritten(
  { ...TRIGGER_OPTS, document: 'reports/{id}' },
  async (event) => {
    const id = event.params.id;
    await runSafely('onReportWritten', event, { reportId: id }, async () => {
      const deps = buildDeps();
      if (!deps) return 'disabled';
      const before = event.data?.before?.exists ? (event.data.before.data() as ReportData) : null;
      const after = event.data?.after?.exists ? (event.data.after.data() as ReportData) : null;
      return syncReport(deps, id, before, after);
    });
  },
);

export const onExpenseWritten = onDocumentWritten(
  { ...TRIGGER_OPTS, document: 'expenses/{id}' },
  async (event) => {
    const id = event.params.id;
    await runSafely('onExpenseWritten', event, { expenseId: id }, async () => {
      const deps = buildDeps();
      if (!deps) return 'disabled';
      const before = event.data?.before?.exists ? (event.data.before.data() as ExpenseData) : null;
      const after = event.data?.after?.exists ? (event.data.after.data() as ExpenseData) : null;
      return syncExpense(deps, id, before, after);
    });
  },
);

/**
 * PDF ou photo d'un document arrivé dans Storage (reports/{id}/…) : le téléphone envoie
 * ses fichiers par une file d'attente, parfois après le document lui-même.
 */
export const onReportFileFinalized = onObjectFinalized(TRIGGER_OPTS, async (event) => {
  const path = event.data.name ?? '';
  const id = /^reports\/([^/]+)\//.exec(path)?.[1];
  if (!id) return;
  await runSafely('onReportFileFinalized', event, { reportId: id, path }, async () => {
    const deps = buildDeps();
    if (!deps) return 'disabled';
    const snap = await getFirestore().collection('reports').doc(id).get();
    return syncReportFile(deps, id, snap.exists ? (snap.data() as ReportData) : null, path);
  });
});
