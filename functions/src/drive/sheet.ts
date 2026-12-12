/**
 * Google Sheet "Suivi SPM" : une ligne par bon, clé = N° bon en colonne A.
 * Les fonctions prennent un client `sheets_v4.Sheets` (testables avec un faux client).
 */
import type { sheets_v4 } from 'googleapis';
import { SHEET_HEADERS, columnLetter, findRowIndex } from './naming';

export type Sheets = sheets_v4.Sheets;

const tabCache = new Map<string, string>();

export function clearSheetCaches(): void {
  tabCache.clear();
}

/** Nom du premier onglet du classeur, entre apostrophes pour la notation A1. */
export async function firstTab(sheets: Sheets, spreadsheetId: string): Promise<string> {
  const cached = tabCache.get(spreadsheetId);
  if (cached) return cached;
  const res = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  const title = res.data.sheets?.[0]?.properties?.title ?? 'Feuille 1';
  const quoted = `'${title.replace(/'/g, "''")}'`;
  tabCache.set(spreadsheetId, quoted);
  return quoted;
}

/** Lit la colonne A ; écrit la ligne d'en-tête si la cellule A1 est vide. */
async function readColumnA(sheets: Sheets, spreadsheetId: string, tab: string): Promise<unknown[][]> {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tab}!A:A`,
    majorDimension: 'ROWS',
  });
  const values = (res.data.values ?? []) as unknown[][];
  if (!values.length || !String(values[0]?.[0] ?? '').trim()) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tab}!A1:${columnLetter(SHEET_HEADERS.length - 1)}1`,
      valueInputOption: 'RAW',
      requestBody: { values: [[...SHEET_HEADERS]] },
    });
    if (!values.length) values.push([SHEET_HEADERS[0]]);
    else values[0] = [SHEET_HEADERS[0]];
  }
  return values;
}

/**
 * Met à jour (ou ajoute) la ligne du bon. `row` commence en colonne A ;
 * les colonnes au-delà de row.length ne sont pas touchées.
 * `lookupKeys` : n° de bon à rechercher en colonne A, par ordre de priorité
 * (ex. [nouveau n°, ancien n°] quand le n° du bon a été corrigé).
 * Renvoie le numéro de ligne (1-based) écrit.
 */
export async function upsertRow(
  sheets: Sheets,
  spreadsheetId: string,
  lookupKeys: string[],
  row: string[],
): Promise<number> {
  const tab = await firstTab(sheets, spreadsheetId);
  const colA = await readColumnA(sheets, spreadsheetId, tab);
  let idx = -1;
  for (const key of lookupKeys) {
    idx = findRowIndex(colA, key);
    if (idx >= 0) break;
  }
  const lastCol = columnLetter(row.length - 1);
  if (idx >= 0) {
    const rowNumber = idx + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tab}!A${rowNumber}:${lastCol}${rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [row] },
    });
    return rowNumber;
  }
  // Écriture explicite à la première ligne libre (plutôt que values.append, qui
  // peut décaler les colonnes si le tableau contient des lignes vides).
  const rowNumber = colA.length + 1;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!A${rowNumber}:${lastCol}${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [row] },
  });
  return rowNumber;
}

/**
 * Écrit une cellule de la ligne du bon. Renvoie false si le bon n'a pas de ligne.
 */
export async function setCell(
  sheets: Sheets,
  spreadsheetId: string,
  numeroBon: string,
  colIndex: number,
  value: string,
): Promise<boolean> {
  const tab = await firstTab(sheets, spreadsheetId);
  const colA = await readColumnA(sheets, spreadsheetId, tab);
  const idx = findRowIndex(colA, numeroBon);
  if (idx < 0) return false;
  const cell = `${columnLetter(colIndex)}${idx + 1}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!${cell}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[value]] },
  });
  return true;
}
