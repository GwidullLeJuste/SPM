/**
 * Logique de synchronisation Drive / Sheet, indépendante de Firebase :
 * toutes les dépendances (clients Google, Firestore, Storage) sont injectées
 * via `SyncDeps`, ce qui permet de la tester avec des faux.
 */
import type { Readable } from 'stream';
import { cheminDeLaNote, cheminDuBon, cheminDuDocument } from '../shared/chemins';
import { DRIVE_LAYOUT } from '../partage/models';
import type { Expense, Report, WorkOrder } from '../partage/models';
import {
  Drive,
  DriveScope,
  ensureFolder,
  ensureFolderPath,
  getDriveScope,
  httpStatus,
  listChildNames,
  moveFolder,
  trashFile,
  uploadFile,
  VerrouDossiers,
} from './driveApi';
import {
  COL,
  DELETED_LABEL,
  EXPENSE_COL,
  EXPENSE_DRIVE_FIELDS,
  EXPENSE_SERVER_FIELDS,
  ExpenseDriveFields,
  buildExpenseRow,
  deepEqual,
  expenseFileName,
  expenseFolderPath,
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
import { FRAIS_TAB, Sheets, setCell, setCellIn, upsertRow, upsertRowIn } from './sheet';

export type WorkOrderData = Partial<WorkOrder> & WorkOrderDriveFields;
export type ReportData = Partial<Report> & ReportDriveFields;
export type ExpenseData = Partial<Expense> & ExpenseDriveFields;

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
  updateExpense(id: string, data: ExpenseDriveFields): Promise<void>;
  /** uid -> displayName (uid si inconnu), dans l'ordre */
  userNames(uids: string[]): Promise<string[]>;
  log: Log;
  now?: () => Date;
  /** Réservation des créations de dossiers (pas de doublon si deux déclenchements se croisent) */
  verrou?: VerrouDossiers;
}

/** Contexte Drive + verrou des dossiers */
async function scopeOf(deps: SyncDeps): Promise<DriveScope> {
  return { ...(await getDriveScope(deps.drive, deps.rootFolderId)), verrou: deps.verrou };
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
  const bon = wo.id;
  if (!bon) throw new Error('Bon sans id : dossier Drive non marqué refusé');
  if (existingFolderId && (await moveFolder(deps.drive, existingFolderId, parentId, name, bon))) {
    folderId = existingFolderId;
  } else {
    if (existingFolderId) deps.log.warn('Dossier Drive introuvable ou pas celui du bon, recréation', { existingFolderId });
    folderId = await ensureFolder(deps.drive, scope, parentId, name, bon);
    // le verrou peut rendre un dossier créé avant un changement de bailleur ou d'année : le remettre en place
    await moveFolder(deps.drive, folderId, parentId, name, bon);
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

type SyncResult = 'skipped' | 'synced' | 'deleted';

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
  const scope = await scopeOf(deps);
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
  // Seulement le fichier rangé sous le bon lui-même (sources/{id}/…)
  const src = cheminDuBon(after.sourceFilePath, id) ? after.sourceFilePath : undefined;
  if (after.sourceFilePath && !src) deps.log.warn("Fichier d'origine hors du dossier du bon : ignoré", { id });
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
          cle: `bt:${id}:${src}`,
          scope,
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
  if (!cheminDuDocument(after.pdfPath, id)) {
    deps.log.warn('PDF hors du dossier du document : ignoré', { id });
    return 'skipped';
  }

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
  // Seulement les photos rangées sous le document lui-même (reports/{id}/…)
  const photoPaths = (after.photoPaths ?? []).filter((p): p is string => cheminDuDocument(p, id));
  // Rien de nouveau côté Drive (ex. changement de statut) : on vérifie quand même
  // les photos si la liste a changé.
  if (!pdfChanged && !changed.includes('photoPaths')) return 'skipped';

  const scope = await scopeOf(deps);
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
      folderId = await ensureWorkOrderFolder(deps, scope, { ...wo, id: after.workOrderId as string }, undefined);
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
          // Dossier marqué pour ce n° de bon (id) : jamais celui d'un autre bon au même nom
          id: after.workOrderId as string,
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
        cle: `pdf:${id}`,
        scope,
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
      const name = photoFileName(after, id, photoPaths[i], now);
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
        cle: `photo:${id}:${photoPaths[i]}`,
        scope,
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

/**
 * Fichier d'un document (PDF ou photo) arrivé dans Storage après l'écriture du document :
 * le téléphone envoie le fichier par sa file d'attente, souvent après le document, et la
 * synchro du document l'avait alors trouvé absent. On refait la copie pour ce fichier.
 */
export async function syncReportFile(
  deps: SyncDeps,
  id: string,
  report: ReportData | null,
  path: string,
): Promise<SyncResult> {
  if (!report || !cheminDuDocument(path, id)) return 'skipped';
  // « Avant » fictif sans ce fichier : syncReport le voit comme nouveau
  if (report.pdfPath === path) return syncReport(deps, id, { ...report, pdfPath: undefined }, report);
  if ((report.photoPaths ?? []).includes(path)) return syncReport(deps, id, { ...report, photoPaths: [] }, report);
  return 'skipped';
}

/**
 * Synchronise une note de frais : copie des tickets dans
 * "Notes de frais/<Année>/<MM - Mois>/" et ligne de l'onglet "Frais".
 * Un changement de statut seul ne met à jour que la ligne.
 */
export async function syncExpense(
  deps: SyncDeps,
  id: string,
  before: ExpenseData | null,
  after: ExpenseData | null,
): Promise<SyncResult> {
  if (!after) {
    if (deps.sheetId) {
      const ok = await setCellIn(deps.sheets, deps.sheetId, FRAIS_TAB, id, EXPENSE_COL.statut, DELETED_LABEL);
      deps.log.info('Note de frais supprimée', { id, sheetRowFound: ok });
    }
    return 'deleted';
  }
  const changed = changedFields(
    before as Record<string, unknown> | null,
    after as Record<string, unknown>,
    EXPENSE_SERVER_FIELDS,
  );
  if (before && changed.length === 0) return 'skipped';

  // Nom de la fiche users/{authorId}, jamais celui écrit par le téléphone
  const authorName = after.authorId ? ((await deps.userNames([after.authorId]))[0] ?? '') : '';
  const expense: ExpenseData = { ...after, authorName };

  // Seulement les tickets rangés sous la note elle-même (expenses/{auteur}/{id}/…)
  const photoPaths = (after.photoPaths ?? []).filter((p): p is string => cheminDeLaNote(p, after.authorId, id));
  const oldIds = (after.driveFileIds ?? []).filter((x) => typeof x === 'string');
  const driveChanged =
    !before ||
    changed.some((f) => (EXPENSE_DRIVE_FIELDS as readonly string[]).includes(f)) ||
    (photoPaths.length > 0 && !oldIds.some(Boolean));

  let fileUrl = after.driveFileUrl;
  if (driveChanged && (photoPaths.length || oldIds.length)) {
    const now = nowOf(deps);
    const ids: string[] = [];
    let firstUrl: string | undefined;
    if (photoPaths.length) {
      const scope = await scopeOf(deps);
      const folderId = await ensureFolderPath(deps.drive, scope, deps.rootFolderId, expenseFolderPath(after.date, now));
      for (let i = 0; i < photoPaths.length; i++) {
        const stored = deps.file(photoPaths[i]);
        const meta = await stored.metadata();
        if (!meta) {
          deps.log.warn('Ticket absent de Storage', { id, path: photoPaths[i] });
          ids.push(oldIds[i] ?? '');
          continue;
        }
        const name = expenseFileName(expense, photoPaths[i], i, photoPaths.length, meta.contentType, now);
        const uploaded = await uploadFile(
          deps.drive,
          {
            name,
            parentId: folderId,
            mimeType: meta.contentType || 'image/jpeg',
            body: stored.open(),
            existingFileId: oldIds[i] || undefined,
            moveIfNeeded: true,
          },
          () => stored.open(),
        );
        ids.push(uploaded.id);
        if (!firstUrl) firstUrl = uploaded.url;
      }
    }
    // Tickets retirés de la note : copies Drive mises à la corbeille.
    for (const extra of oldIds.slice(photoPaths.length)) if (extra) await trashFile(deps.drive, extra);

    const firstId = ids.find(Boolean) ?? '';
    fileUrl = firstId ? firstUrl ?? after.driveFileUrl : '';
    const updates: ExpenseDriveFields = { driveFileIds: ids, driveFileId: firstId, driveFileUrl: fileUrl ?? '' };
    if (
      !deepEqual(updates.driveFileIds, after.driveFileIds) ||
      updates.driveFileId !== (after.driveFileId ?? '') ||
      updates.driveFileUrl !== (after.driveFileUrl ?? '')
    ) {
      await deps.updateExpense(id, updates);
    }
    deps.log.info('Tickets copiés dans Drive', { id, files: ids.length });
  }

  if (deps.sheetId) {
    const row = buildExpenseRow(id, expense, fileUrl || undefined);
    const rowNumber = await upsertRowIn(deps.sheets, deps.sheetId, FRAIS_TAB, [id], row);
    deps.log.info('Onglet Frais mis à jour', { id, rowNumber });
  }
  return 'synced';
}
