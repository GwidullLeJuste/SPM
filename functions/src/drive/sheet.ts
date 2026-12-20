/**
 * Google Sheet "Suivi SPM".
 *  - 1er onglet : une ligne par bon, clé = id du bon en dernière colonne (masquée).
 *  - onglet "Frais" : une ligne par note de frais, clé = ID en dernière colonne (masquée).
 * Les fonctions prennent un client `sheets_v4.Sheets` (testables avec un faux client).
 */
import type { sheets_v4 } from 'googleapis';
import { COL, EXPENSE_SHEET_HEADERS, EXPENSE_TAB, SHEET_HEADERS, columnLetter, findRowIndex } from './naming';

export type Sheets = sheets_v4.Sheets;
type CellValue = string | number;

/** Description d'un onglet tenu par la synchro. */
interface TabSpec {
  /** Nom de l'onglet ; undefined = premier onglet du classeur. */
  title?: string;
  headers: readonly string[];
  /** Colonne (0-based) contenant la clé de la ligne. */
  keyCol: number;
  /** Colonnes (0-based) masquées à la création de l'onglet. */
  hiddenCols?: number[];
}

const SUIVI_TAB: TabSpec = { headers: SHEET_HEADERS, keyCol: COL.id, hiddenCols: [COL.id] };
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

async function masquer(sheets: Sheets, spreadsheetId: string, sheetId: number | null | undefined, cols?: number[]) {
  if (!cols?.length || typeof sheetId !== 'number') return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: cols.map((c) => ({
        updateDimensionProperties: {
          range: { sheetId, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 },
          properties: { hiddenByUser: true },
          fields: 'hiddenByUser',
        },
      })),
    },
  });
}

/**
 * Nom (entre apostrophes, notation A1) de l'onglet ; crée l'onglet nommé s'il
 * n'existe pas (avec ses colonnes masquées).
 */
async function resolveTab(sheets: Sheets, spreadsheetId: string, spec: TabSpec): Promise<string> {
  const cacheKey = `${spreadsheetId}/${spec.title ?? ''}`;
  const cached = tabCache.get(cacheKey);
  if (cached) return cached;
  const res = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties(sheetId,title)' });
  const props = (res.data.sheets ?? []).map((s) => s.properties ?? {});
  let title: string;
  if (!spec.title) {
    title = props[0]?.title ?? 'Feuille 1';
    // 1er onglet déjà là : colonnes masquées reposées à chaque démarrage (sans effet si déjà masquées)
    await masquer(sheets, spreadsheetId, props[0]?.sheetId, spec.hiddenCols);
  } else {
    title = spec.title;
    if (!props.some((p) => p.title === spec.title)) {
      const created = await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: [{ addSheet: { properties: { title: spec.title } } }] },
      });
      const sheetId = created.data.replies?.[0]?.addSheet?.properties?.sheetId;
      await masquer(sheets, spreadsheetId, sheetId, spec.hiddenCols);
    }
  }
  const quoted = quote(title);
  tabCache.set(cacheKey, quoted);
  return quoted;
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
 * `lookupKeys` : clés à rechercher, par ordre de priorité (la 1re est écrite sur une nouvelle ligne ;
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
  // Nouvelle ligne dont la clé est hors de `row` (colonne masquée) : écrite dans le même appel,
  // en texte (apostrophe), jamais une ligne sans clé
  const values: CellValue[] =
    idx < 0 && spec.keyCol >= row.length
      ? [...row, ...Array<string>(spec.keyCol - row.length).fill(''), `'${lookupKeys[0]}`]
      : row;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!A${rowNumber}:${columnLetter(values.length - 1)}${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [values] },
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

/** Suivi des bons (1er onglet, clé = id du bon). */
export function upsertRow(sheets: Sheets, spreadsheetId: string, lookupKeys: string[], row: CellValue[]) {
  return upsertRowIn(sheets, spreadsheetId, SUIVI_TAB, lookupKeys, row);
}

export function setCell(sheets: Sheets, spreadsheetId: string, bonId: string, colIndex: number, value: CellValue) {
  return setCellIn(sheets, spreadsheetId, SUIVI_TAB, bonId, colIndex, value);
}
