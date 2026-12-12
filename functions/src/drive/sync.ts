/**
 * Logique de synchronisation Drive / Sheet, indépendante de Firebase :
 * toutes les dépendances (clients Google, Firestore, Storage) sont injectées
 * via `SyncDeps`, ce qui permet de la tester avec des faux.
 */
import type { Readable } from 'stream';
import { DRIVE_LAYOUT } from '../shared/models';
import type { Report, WorkOrder } from '../shared/models';
import {
  Drive,
  DriveScope,
  ensureFolder,
  ensureFolderPath,
  getDriveScope,
  httpStatus,
  listChildNames,
  moveFolder,
  uploadFile,
} from './driveApi';
import {
  COL,
  DELETED_LABEL,
  REPORT_SERVER_FIELDS,
  ReportDriveFields,
  WORK_ORDER_SERVER_FIELDS,
  WorkOrderDriveFields,
  buildSheetRow,
  changedFields,
  devisSansBonFolderPath,
  driveFolderUrl,
  folderKeyChanged,
  isSansBon,
  photoFileName,
  reportPdfName,
  sourceFileName,
  workOrderFolderPath,
} from './naming';
import { Sheets, setCell, upsertRow } from './sheet';

export type WorkOrderData = Partial<WorkOrder> & WorkOrderDriveFields;
export type ReportData = Partial<Report> & ReportDriveFields;

export interface StoredFile {
  /** null si l'objet n'existe pas dans Storage */
  metadata(): Promise<{ contentType?: string; md5Hash?: string } | null>;
  open(): Readable;
}

export interface Log {
  info(msg: string, data?: object): void;
  warn(msg: string, data?: object): void;
  error(msg: string, data?: object): void;
}

export interface SyncDeps {
  drive: Drive;
  sheets: Sheets;
  rootFolderId: string;
  /** Vide = pas de Google Sheet de suivi */
  sheetId: string;
  file(path: string): StoredFile;
  getWorkOrder(id: string): Promise<WorkOrderData | null>;
  updateWorkOrder(id: string, data: WorkOrderDriveFields): Promise<void>;
  updateReport(id: string, data: ReportDriveFields): Promise<void>;
  /** uid -> displayName (uid si inconnu), dans l'ordre */
  userNames(uids: string[]): Promise<string[]>;
  log: Log;
  now?: () => Date;
}

function nowOf(deps: SyncDeps): Date {
  return deps.now ? deps.now() : new Date();
}

/**
 * Trouve / crée (ou déplace si bailleur, n°, résidence, ville ou année ont changé)
 * le dossier Drive du bon, avec son sous-dossier Photos.
 */
async function ensureWorkOrderFolder(
  deps: SyncDeps,
  scope: DriveScope,
  wo: WorkOrderData,
  existingFolderId: string | undefined,
): Promise<string> {
  const path = workOrderFolderPath(wo, nowOf(deps));
  const parentId = await ensureFolderPath(deps.drive, scope, deps.rootFolderId, path.slice(0, -1));
  const name = path[path.length - 1];
  let folderId: string | undefined;
  if (existingFolderId && (await moveFolder(deps.drive, existingFolderId, parentId, name))) {
    folderId = existingFolderId;
  } else {
    if (existingFolderId) deps.log.warn('Dossier Drive introuvable, recréation', { existingFolderId });
    folderId = await ensureFolder(deps.drive, scope, parentId, name);
  }
  await ensureFolder(deps.drive, scope, folderId, DRIVE_LAYOUT.photosFolder);
  return folderId;
}

async function upsertWorkOrderRow(
  deps: SyncDeps,
  wo: WorkOrderData,
  folderId: string | undefined,
  previousNumero?: string,
): Promise<void> {
  const numero = String(wo.numeroBon ?? '').trim();
  if (!deps.sheetId) return;
  if (!numero) {
    deps.log.warn('Bon sans numéro : pas de ligne dans le Suivi SPM', { id: wo.id });
    return;
  }
  const names = await deps.userNames(wo.assignedTo ?? []);
  const row = buildSheetRow(wo, names, folderId ? driveFolderUrl(folderId) : undefined);
  const keys = [numero];
  if (previousNumero && previousNumero.trim() && previousNumero.trim() !== numero) keys.push(previousNumero.trim());
  const rowNumber = await upsertRow(deps.sheets, deps.sheetId, keys, row);
  deps.log.info('Suivi SPM mis à jour', { numeroBon: numero, rowNumber });
}

export type SyncResult = 'skipped' | 'synced' | 'deleted';

/** Synchronise un bon de travaux (création / modification / suppression). */
export async function syncWorkOrder(
  deps: SyncDeps,
  id: string,
  before: WorkOrderData | null,
  after: WorkOrderData | null,
): Promise<SyncResult> {
  // --- Suppression : on marque la ligne, on ne touche pas au Drive.
  if (!after) {
    const numero = String(before?.numeroBon ?? '').trim();
    if (deps.sheetId && numero) {
      const ok = await setCell(deps.sheets, deps.sheetId, numero, COL.statut, DELETED_LABEL);
      deps.log.info('Bon supprimé', { id, numeroBon: numero, sheetRowFound: ok });
    }
    return 'deleted';
  }

  const changed = changedFields(
    before as Record<string, unknown> | null,
    after as Record<string, unknown>,
    WORK_ORDER_SERVER_FIELDS,
  );
  if (before && changed.length === 0) return 'skipped'; // écriture de nos propres champs

  const wo: WorkOrderData = { ...after, id };
  const scope = await getDriveScope(deps.drive, deps.rootFolderId);
  const updates: WorkOrderDriveFields = {};

  // --- Dossier
  let folderId = after.driveFolderId;
  const keyChanged = folderKeyChanged(before, after);
  if (!folderId || keyChanged) {
    folderId = await ensureWorkOrderFolder(deps, scope, wo, folderId);
    if (folderId !== after.driveFolderId) {
      updates.driveFolderId = folderId;
      updates.driveFolderUrl = driveFolderUrl(folderId);
    }
    deps.log.info('Dossier Drive du bon prêt', { id, folderId, keyChanged });
  }

  // --- Fichier d'origine
  const src = after.sourceFilePath;
  if (src && (!after.driveSourceFileId || after.driveSourceFilePath !== src)) {
    const stored = deps.file(src);
    const meta = await stored.metadata();
    if (!meta) {
      deps.log.warn("Fichier d'origine absent de Storage", { id, sourceFilePath: src });
    } else {
      const name = sourceFileName(after.numeroBon, src, meta.contentType);
      const uploaded = await uploadFile(
        deps.drive,
        {
          name,
          parentId: folderId,
          mimeType: meta.contentType || 'application/octet-stream',
          body: stored.open(),
          existingFileId: after.driveSourceFileId,
        },
        () => stored.open(),
      );
      updates.driveSourceFileId = uploaded.id;
      updates.driveSourceFilePath = src;
      deps.log.info("Fichier d'origine copié dans Drive", { id, name, fileId: uploaded.id });
    }
  } else if (src && after.driveSourceFileId && before && before.numeroBon !== after.numeroBon) {
    // N° de bon corrigé : renommer BT_<N°Bon>.<ext>
    const name = sourceFileName(after.numeroBon, src);
    await deps.drive.files.update({
      fileId: after.driveSourceFileId,
      requestBody: { name },
      supportsAllDrives: true,
    }).catch((err: unknown) => {
      if (httpStatus(err) === 404) deps.log.warn('Fichier BT introuvable pour renommage', { id });
      else throw err;
    });
  }

  if (Object.keys(updates).length) await deps.updateWorkOrder(id, updates);

  // --- Google Sheet
  await upsertWorkOrderRow(deps, wo, folderId, before?.numeroBon);
  return 'synced';
}

/** Synchronise une attestation / un devis (PDF + photos + lien dans le Suivi). */
export async function syncReport(
  deps: SyncDeps,
  id: string,
  before: ReportData | null,
  after: ReportData | null,
): Promise<SyncResult> {
  if (!after) {
    deps.log.info('Rapport supprimé : fichiers Drive conservés', { id, driveFileId: before?.driveFileId });
    return 'deleted';
  }
  const changed = changedFields(
    before as Record<string, unknown> | null,
    after as Record<string, unknown>,
    REPORT_SERVER_FIELDS,
  );
  if (before && changed.length === 0) return 'skipped';
  if (!after.pdfPath) return 'skipped'; // brouillon sans PDF

  const pdf = deps.file(after.pdfPath);
  const meta = await pdf.metadata();
  if (!meta) {
    deps.log.warn('PDF absent de Storage', { id, pdfPath: after.pdfPath });
    return 'skipped';
  }
  const pdfChanged =
    !after.driveFileId ||
    before?.pdfPath !== after.pdfPath ||
    (!!meta.md5Hash && after.drivePdfMd5 !== meta.md5Hash);
  const photoPaths = (after.photoPaths ?? []).filter((p) => typeof p === 'string' && p);
  // Rien de nouveau côté Drive (ex. changement de statut) : on vérifie quand même
  // les photos si la liste a changé.
  if (!pdfChanged && !changed.includes('photoPaths')) return 'skipped';

  const scope = await getDriveScope(deps.drive, deps.rootFolderId);
  const now = nowOf(deps);

  // --- Dossier cible
  let folderId: string;
  let wo: WorkOrderData | null = null;
  if (isSansBon(after)) {
    folderId = await ensureFolderPath(deps.drive, scope, deps.rootFolderId, devisSansBonFolderPath(after.dateIntervention, now));
  } else {
    wo = await deps.getWorkOrder(after.workOrderId as string);
    if (wo?.driveFolderId) {
      folderId = wo.driveFolderId;
    } else if (wo) {
      folderId = await ensureWorkOrderFolder(deps, scope, wo, undefined);
      await deps.updateWorkOrder(after.workOrderId as string, {
        driveFolderId: folderId,
        driveFolderUrl: driveFolderUrl(folderId),
      });
    } else {
      deps.log.warn('Bon introuvable, dossier construit depuis le rapport', { id, workOrderId: after.workOrderId });
      folderId = await ensureWorkOrderFolder(
        deps,
        scope,
        {
          bailleur: after.bailleur,
          numeroBon: after.numeroBon,
          residence: after.residence,
          adresse: after.adresse,
          dateEmission: after.dateIntervention,
        },
        undefined,
      );
    }
  }

  const updates: ReportDriveFields = {};

  // --- PDF
  let fileUrl = after.driveFileUrl;
  if (pdfChanged) {
    const name = reportPdfName(after, now);
    const uploaded = await uploadFile(
      deps.drive,
      {
        name,
        parentId: folderId,
        mimeType: 'application/pdf',
        body: pdf.open(),
        existingFileId: after.driveFileId,
      },
      () => pdf.open(),
    );
    fileUrl = uploaded.url;
    updates.driveFileId = uploaded.id;
    updates.driveFileUrl = uploaded.url;
    if (meta.md5Hash) updates.drivePdfMd5 = meta.md5Hash;
    deps.log.info('PDF copié dans Drive', { id, name, fileId: uploaded.id, updated: !!after.driveFileId });
  }

  // --- Photos
  if (photoPaths.length) {
    const photosId = await ensureFolder(deps.drive, scope, folderId, DRIVE_LAYOUT.photosFolder);
    const existing = await listChildNames(deps.drive, scope, photosId);
    let copied = 0;
    for (let i = 0; i < photoPaths.length; i++) {
      const name = photoFileName(after, i, now);
      if (existing.has(name)) continue;
      const photo = deps.file(photoPaths[i]);
      const pmeta = await photo.metadata();
      if (!pmeta) {
        deps.log.warn('Photo absente de Storage', { id, path: photoPaths[i] });
        continue;
      }
      await uploadFile(deps.drive, {
        name,
        parentId: photosId,
        mimeType: pmeta.contentType || 'image/jpeg',
        body: photo.open(),
      });
      existing.add(name);
      copied++;
    }
    if (copied) deps.log.info('Photos copiées dans Drive', { id, copied });
  }

  if (Object.keys(updates).length) await deps.updateReport(id, updates);

  // --- Lien dans le Suivi SPM
  const numero = String(after.numeroBon ?? wo?.numeroBon ?? '').trim();
  if (pdfChanged && deps.sheetId && !isSansBon(after) && numero && fileUrl) {
    const col = after.type === 'devis' ? COL.devis : COL.attestation;
    let ok = await setCell(deps.sheets, deps.sheetId, numero, col, fileUrl);
    if (!ok && wo) {
      await upsertWorkOrderRow(deps, { ...wo, id: after.workOrderId as string }, folderId);
      ok = await setCell(deps.sheets, deps.sheetId, String(wo.numeroBon ?? numero), col, fileUrl);
    }
    if (!ok) deps.log.warn('Ligne du bon absente du Suivi SPM', { id, numeroBon: numero });
  }
  return 'synced';
}
