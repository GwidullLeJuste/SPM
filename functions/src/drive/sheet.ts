/**
 * Google Sheet "Suivi SPM".
 *  - 1er onglet : une ligne par bon, clé = N° bon en colonne A.
 *  - onglet "Frais" : une ligne par note de frais, clé = ID en dernière colonne (masquée).
 * Les fonctions prennent un client `sheets_v4.Sheets` (testables avec un faux client).
 */
import type { sheets_v4 } from 'googleapis';
import { EXPENSE_SHEET_HEADERS, EXPENSE_TAB, SHEET_HEADERS, columnLetter, findRowIndex } from './naming';

export type Sheets = sheets_v4.Sheets;
export type CellValue = string | number;

/** Description d'un onglet tenu par la synchro. */
export interface TabSpec {
  /** Nom de l'onglet ; undefined = premier onglet du classeur. */
  title?: string;
  headers: readonly string[];
  /** Colonne (0-based) contenant la clé de la ligne. */
  keyCol: number;
  /** Colonnes (0-based) masquées à la création de l'onglet. */
  hiddenCols?: number[];
}

export const SUIVI_TAB: TabSpec = { headers: SHEET_HEADERS, keyCol: 0 };
export const FRAIS_TAB: TabSpec = {
  title: EXPENSE_TAB,
  headers: EXPENSE_SHEET_HEADERS,
  keyCol: EXPENSE_SHEET_HEADERS.length - 1,
  hiddenCols: [EXPENSE_SHEET_HEADERS.length - 1],
};

const tabCache = new Map<string, string>();

export function clearSheetCaches(): void {
  tabCache.clear();
}

function quote(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

/**
 * Nom (entre apostrophes, notation A1) de l'onglet ; crée l'onglet nommé s'il
 * n'existe pas (avec ses colonnes masquées).
 */
export async function resolveTab(sheets: Sheets, spreadsheetId: string, spec: TabSpec): Promise<string> {
  const cacheKey = `${spreadsheetId}/${spec.title ?? ''}`;
  const cached = tabCache.get(cacheKey);
  if (cached) return cached;
  const res = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties(sheetId,title)' });
  const props = (res.data.sheets ?? []).map((s) => s.properties ?? {});
  let title: string;
  if (!spec.title) {
    title = props[0]?.title ?? 'Feuille 1';
  } else {
    title = spec.title;
    if (!props.some((p) => p.title === spec.title)) {
      const created = await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: [{ addSheet: { properties: { title: spec.title } } }] },
      });
      const sheetId = created.data.replies?.[0]?.addSheet?.properties?.sheetId;
      if (spec.hiddenCols?.length && typeof sheetId === 'number') {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: {
            requests: spec.hiddenCols.map((c) => ({
              updateDimensionProperties: {
                range: { sheetId, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 },
                properties: { hiddenByUser: true },
                fields: 'hiddenByUser',
              },
            })),
          },
        });
      }
    }
  }
  const quoted = quote(title);
  tabCache.set(cacheKey, quoted);
  return quoted;
}

/** Nom du premier onglet du classeur (compatibilité). */
export async function firstTab(sheets: Sheets, spreadsheetId: string): Promise<string> {
  return resolveTab(sheets, spreadsheetId, SUIVI_TAB);
}

/**
 * Lit la colonne clé ; écrit la ligne d'en-tête si la ligne 1 est vide.
 * Renvoie les valeurs de la colonne clé et le nombre de lignes occupées.
 */
async function readKeys(
  sheets: Sheets,
  spreadsheetId: string,
  tab: string,
  spec: TabSpec,
): Promise<{ keys: unknown[][]; used: number }> {
  const keyLetter = columnLetter(spec.keyCol);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tab}!A:${keyLetter}`,
    majorDimension: 'ROWS',
  });
  const rows = (res.data.values ?? []) as unknown[][];
  const headerEmpty = !rows.length || rows[0].every((v) => !String(v ?? '').trim());
  if (headerEmpty) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tab}!A1:${columnLetter(spec.headers.length - 1)}1`,
      valueInputOption: 'RAW',
      requestBody: { values: [[...spec.headers]] },
    });
    if (!rows.length) rows.push([...spec.headers]);
    else rows[0] = [...spec.headers];
  }
  return { keys: rows.map((r) => [r?.[spec.keyCol]]), used: rows.length };
}

/**
 * Met à jour (ou ajoute) la ligne. `row` commence en colonne A ; les colonnes
 * au-delà de row.length ne sont pas touchées.
 * `lookupKeys` : clés à rechercher, par ordre de priorité (ex. [nouveau n°,
 * ancien n°] quand le n° du bon a été corrigé).
 * Renvoie le numéro de ligne (1-based) écrit.
 */
export async function upsertRowIn(
  sheets: Sheets,
  spreadsheetId: string,
  spec: TabSpec,
  lookupKeys: string[],
  row: CellValue[],
): Promise<number> {
  const tab = await resolveTab(sheets, spreadsheetId, spec);
  const { keys, used } = await readKeys(sheets, spreadsheetId, tab, spec);
  let idx = -1;
  for (const key of lookupKeys) {
    idx = findRowIndex(keys, key);
    if (idx >= 0) break;
  }
  // Nouvelle ligne : écriture explicite à la première ligne libre (plutôt que
  // values.append, qui peut décaler les colonnes si le tableau a des trous).
  const rowNumber = idx >= 0 ? idx + 1 : used + 1;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!A${rowNumber}:${columnLetter(row.length - 1)}${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [row] },
  });
  return rowNumber;
}

/** Écrit une cellule de la ligne `key`. Renvoie false si la ligne n'existe pas. */
export async function setCellIn(
  sheets: Sheets,
  spreadsheetId: string,
  spec: TabSpec,
  key: string,
  colIndex: number,
  value: CellValue,
): Promise<boolean> {
  const tab = await resolveTab(sheets, spreadsheetId, spec);
  const { keys } = await readKeys(sheets, spreadsheetId, tab, spec);
  const idx = findRowIndex(keys, key);
  if (idx < 0) return false;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!${columnLetter(colIndex)}${idx + 1}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[value]] },
  });
  return true;
}

/** Suivi des bons (1er onglet, clé = N° bon en colonne A). */
export function upsertRow(sheets: Sheets, spreadsheetId: string, lookupKeys: string[], row: CellValue[]) {
  return upsertRowIn(sheets, spreadsheetId, SUIVI_TAB, lookupKeys, row);
}

export function setCell(sheets: Sheets, spreadsheetId: string, numeroBon: string, colIndex: number, value: CellValue) {
  return setCellIn(sheets, spreadsheetId, SUIVI_TAB, numeroBon, colIndex, value);
}
