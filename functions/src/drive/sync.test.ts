import { Readable } from 'stream';
import { VerrouDossiers, clearDriveCaches, ensureFolder, ensureFolderPath, uploadFile } from './driveApi';
import { clearSheetCaches, setCell, upsertRow } from './sheet';
import {
  ExpenseData,
  ReportData,
  SyncDeps,
  WorkOrderData,
  syncExpense,
  syncReport,
  syncReportFile,
  syncWorkOrder,
} from './sync';
import { FOLDER_MIME } from './naming';

// ---------------------------------------------------------------------------
// Faux clients Google
// ---------------------------------------------------------------------------

interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed?: boolean;
  content?: string;
  appProperties?: Record<string, string>;
}

async function readAll(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of body as Readable) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks).toString();
}

function unescapeQ(s: string): string {
  return s.replace(/\\(.)/g, '$1');
}

class FakeDrive {
  files = new Map<string, FakeFile>();
  calls: { op: string; params: Record<string, unknown> }[] = [];
  private seq = 0;

  constructor(rootId: string) {
    this.files.set(rootId, { id: rootId, name: 'SPM Interventions', mimeType: FOLDER_MIME, parents: [] });
  }

  byPath(...names: string[]): FakeFile | undefined {
    let parent = 'ROOT';
    let found: FakeFile | undefined;
    for (const n of names) {
      found = [...this.files.values()].find((f) => f.parents.includes(parent) && f.name === n && !f.trashed);
      if (!found) return undefined;
      parent = found.id;
    }
    return found;
  }

  children(parentId: string): FakeFile[] {
    return [...this.files.values()].filter((f) => f.parents.includes(parentId) && !f.trashed);
  }

  api = {
    files: {
      get: async (p: { fileId: string; supportsAllDrives?: boolean }) => {
        this.calls.push({ op: 'get', params: p });
        const f = this.files.get(p.fileId);
        if (!f) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        return { data: { ...f, parents: [...f.parents], driveId: 'SHARED' } };
      },
      list: async (p: { q: string; supportsAllDrives?: boolean; includeItemsFromAllDrives?: boolean }) => {
        this.calls.push({ op: 'list', params: p });
        const parent = /'((?:[^'\\]|\\.)*)' in parents/.exec(p.q)?.[1];
        const name = /name = '((?:[^'\\]|\\.)*)'/.exec(p.q)?.[1];
        let res = [...this.files.values()].filter((f) => !f.trashed);
        if (parent) res = res.filter((f) => f.parents.includes(unescapeQ(parent)));
        if (name !== undefined) res = res.filter((f) => f.name === unescapeQ(name));
        const prop = /appProperties has \{ key='([^']*)' and value='([^']*)' \}/.exec(p.q);
        if (prop) res = res.filter((f) => f.appProperties?.[prop[1]] === prop[2]);
        if (p.q.includes(`mimeType = '${FOLDER_MIME}'`)) res = res.filter((f) => f.mimeType === FOLDER_MIME);
        if (p.q.includes(`mimeType != '${FOLDER_MIME}'`)) res = res.filter((f) => f.mimeType !== FOLDER_MIME);
        return { data: { files: res.map((f) => ({ id: f.id, name: f.name })) } };
      },
      create: async (p: {
        requestBody: { name: string; mimeType?: string; parents: string[]; appProperties?: Record<string, string> };
        media?: { mimeType: string; body: unknown };
        supportsAllDrives?: boolean;
      }) => {
        this.calls.push({ op: 'create', params: p });
        const id = `F${++this.seq}`;
        const f: FakeFile = {
          id,
          name: p.requestBody.name,
          mimeType: p.requestBody.mimeType ?? p.media?.mimeType ?? 'application/octet-stream',
          parents: [...p.requestBody.parents],
          appProperties: p.requestBody.appProperties,
        };
        if (p.media) f.content = await readAll(p.media.body);
        this.files.set(id, f);
        return { data: { id, webViewLink: `https://drive/${id}` } };
      },
      update: async (p: {
        fileId: string;
        requestBody?: { name?: string; trashed?: boolean };
        addParents?: string;
        removeParents?: string;
        media?: { mimeType: string; body: unknown };
        supportsAllDrives?: boolean;
      }) => {
        this.calls.push({ op: 'update', params: p });
        const f = this.files.get(p.fileId);
        if (!f) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        if (p.requestBody?.name) f.name = p.requestBody.name;
        if (p.requestBody?.trashed) f.trashed = true;
        if (p.removeParents) f.parents = f.parents.filter((x) => !p.removeParents!.split(',').includes(x));
        if (p.addParents) f.parents.push(p.addParents);
        if (p.media) f.content = await readAll(p.media.body);
        return { data: { id: f.id, webViewLink: `https://drive/${f.id}` } };
      },
    },
  };
}

type Cell = string | number;

class FakeSheets {
  tabs = new Map<string, Cell[][]>([['Suivi', []]]);
  hidden: { tab: string; col: number }[] = [];
  private ids = new Map<string, number>([['Suivi', 0]]);

  /** Premier onglet (Suivi des bons). */
  get grid(): Cell[][] {
    return this.tabs.get('Suivi')!;
  }
  tab(name: string): Cell[][] {
    return this.tabs.get(name)!;
  }

  private col(letters: string): number {
    let col = 0;
    for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64);
    return col - 1;
  }
  private parse(range: string): { grid: Cell[][]; a1: string } {
    const m = /^'((?:[^']|'')*)'!(.+)$/.exec(range)!;
    const grid = this.tabs.get(m[1].replace(/''/g, "'"));
    if (!grid) throw new Error(`onglet inconnu : ${range}`);
    return { grid, a1: m[2] };
  }

  api = {
    spreadsheets: {
      get: async () => ({
        data: { sheets: [...this.tabs.keys()].map((title) => ({ properties: { title, sheetId: this.ids.get(title) } })) },
      }),
      batchUpdate: async (p: { requestBody: { requests: Record<string, any>[] } }) => {
        const replies: unknown[] = [];
        for (const r of p.requestBody.requests) {
          if (r.addSheet) {
            const title = r.addSheet.properties.title as string;
            const sheetId = this.ids.size + 100;
            this.tabs.set(title, []);
            this.ids.set(title, sheetId);
            replies.push({ addSheet: { properties: { title, sheetId } } });
          } else if (r.updateDimensionProperties) {
            const range = r.updateDimensionProperties.range;
            const tab = [...this.ids.entries()].find(([, v]) => v === range.sheetId)![0];
            this.hidden.push({ tab, col: range.startIndex });
            replies.push({});
          }
        }
        return { data: { replies } };
      },
      values: {
        get: async (p: { range: string }) => {
          const { grid, a1 } = this.parse(p.range);
          const [from, to] = a1.split(':');
          const c0 = this.col(from);
          const c1 = this.col(to);
          const values = grid.map((r) => {
            const out = (r ?? []).slice(c0, c1 + 1).map((v) => v ?? '');
            while (out.length && out[out.length - 1] === '') out.pop();
            return out;
          });
          while (values.length && !values[values.length - 1].length) values.pop();
          return { data: { values } };
        },
        // USER_ENTERED : comme Sheets, l'apostrophe de tête force le texte et n'est pas stockée.
        update: async (p: { range: string; valueInputOption: string; requestBody: { values: Cell[][] } }) => {
          const { grid, a1 } = this.parse(p.range);
          const m = /^([A-Z]+)(\d+)/.exec(a1)!;
          const r0 = Number(m[2]) - 1;
          const c0 = this.col(m[1]);
          p.requestBody.values.forEach((row, i) => {
            const target = (grid[r0 + i] ??= []);
            row.forEach(
              (v, j) =>
                (target[c0 + j] =
                  p.valueInputOption === 'USER_ENTERED' && typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v),
            );
          });
          for (let i = 0; i < grid.length; i++) grid[i] ??= [];
          return { data: {} };
        },
      },
    },
  };
}

// ---------------------------------------------------------------------------

const NOW = new Date('2026-06-15T10:00:00Z');

function makeDeps(opts: { storage?: Record<string, { content: string; contentType?: string; md5?: string }> } = {}) {
  const drive = new FakeDrive('ROOT');
  const sheets = new FakeSheets();
  const storage = opts.storage ?? {};
  const workOrders = new Map<string, WorkOrderData>();
  const reports = new Map<string, ReportData>();
  const woUpdates: Record<string, unknown>[] = [];
  const expenses = new Map<string, ExpenseData>();
  const deps: SyncDeps = {
    drive: drive.api as unknown as SyncDeps['drive'],
    sheets: sheets.api as unknown as SyncDeps['sheets'],
    rootFolderId: 'ROOT',
    sheetId: 'SHEET',
    file: (path) => ({
      metadata: async () =>
        storage[path] ? { contentType: storage[path].contentType, md5Hash: storage[path].md5 } : null,
      open: () => Readable.from([storage[path]?.content ?? '']),
    }),
    getWorkOrder: async (id) => workOrders.get(id) ?? null,
    updateWorkOrder: async (id, data) => {
      woUpdates.push(data as Record<string, unknown>);
      workOrders.set(id, { ...(workOrders.get(id) ?? {}), ...data });
    },
    updateReport: async (id, data) => {
      reports.set(id, { ...(reports.get(id) ?? {}), ...data });
    },
    updateExpense: async (id, data) => {
      expenses.set(id, { ...(expenses.get(id) ?? {}), ...data });
    },
    userNames: async (uids) => uids.map((u) => ({ u1: 'Jean Dupont' } as Record<string, string>)[u] ?? u),
    log: { info: () => undefined, warn: () => undefined, error: () => undefined },
    now: () => NOW,
  };
  return { deps, drive, sheets, workOrders, reports, woUpdates, expenses };
}

const baseWo: WorkOrderData = {
  numeroBon: '123',
  bailleur: 'Erilia',
  residence: "L'Oasis",
  adresse: { rue: '1 rue A', ville: 'Cannes' },
  lieuType: 'logement_occupe',
  locataire: { nom: 'Dupont' },
  objet: 'Serrure',
  dateEmission: '2026-03-01',
  dateEcheance: '2026-03-15',
  status: 'a_planifier',
  assignedTo: ['u1', 'u2'],
  rdv: null,
  sourceFilePath: 'sources/w1/bon.pdf',
  updatedAt: 1,
};

beforeEach(() => {
  clearDriveCaches();
  clearSheetCaches();
});

describe('ensureFolderPath', () => {
  it('crée puis retrouve les dossiers (requêtes échappées, Drive partagé)', async () => {
    const { deps, drive } = makeDeps();
    const scope = { driveId: 'SHARED' };
    const id1 = await ensureFolderPath(deps.drive, scope, 'ROOT', ['Erilia', '2026', "L'Oasis"]);
    const creates = drive.calls.filter((c) => c.op === 'create').length;
    const id2 = await ensureFolderPath(deps.drive, scope, 'ROOT', ['Erilia', '2026', "L'Oasis"]);
    expect(id2).toBe(id1);
    expect(drive.calls.filter((c) => c.op === 'create').length).toBe(creates);
    const list = drive.calls.find((c) => c.op === 'list' && String(c.params.q).includes('Oasis'))!;
    expect(list.params.q).toContain("name = 'L\\'Oasis'");
    expect(list.params).toMatchObject({ supportsAllDrives: true, includeItemsFromAllDrives: true, driveId: 'SHARED' });
    expect(drive.byPath('Erilia', '2026', "L'Oasis")?.id).toBe(id1);
  });
});

/** Faux verrou (transaction Firestore en production) */
function fauxVerrou(): VerrouDossiers & { docs: Map<string, { id?: string; pris?: boolean }> } {
  const docs = new Map<string, { id?: string; pris?: boolean }>();
  return {
    docs,
    prendre: async (cle) => {
      const d = docs.get(cle);
      if (d?.id) return { id: d.id };
      if (d?.pris) return 'occupe';
      docs.set(cle, { pris: true });
      return 'pris';
    },
    poser: async (cle, id) => {
      docs.set(cle, { id });
    },
    oublier: async (cle) => {
      docs.delete(cle);
    },
    attendre: () => new Promise((r) => setImmediate(r)),
  };
}

describe('créations concurrentes (verrou, clé de fichier)', () => {
  it('deux déclenchements en même temps : un seul dossier', async () => {
    const { deps, drive } = makeDeps();
    const scope = { verrou: fauxVerrou() };
    const ids = await Promise.all([
      ensureFolder(deps.drive, scope, 'ROOT', 'Erilia'),
      ensureFolder(deps.drive, scope, 'ROOT', 'Erilia'),
      ensureFolder(deps.drive, scope, 'ROOT', 'Erilia'),
    ]);
    expect(new Set(ids).size).toBe(1);
    expect(drive.children('ROOT').filter((f) => f.name === 'Erilia')).toHaveLength(1);
  });

  it('sans verrou, le doublon existe (ce que le verrou empêche)', async () => {
    const { deps, drive } = makeDeps();
    await Promise.all([ensureFolder(deps.drive, {}, 'ROOT', 'X'), ensureFolder(deps.drive, {}, 'ROOT', 'X')]);
    expect(drive.children('ROOT').filter((f) => f.name === 'X')).toHaveLength(2);
  });

  it('dossier retenu mais supprimé du Drive : recréé', async () => {
    const { deps, drive } = makeDeps();
    const verrou = fauxVerrou();
    const id1 = await ensureFolder(deps.drive, { verrou }, 'ROOT', 'Y');
    drive.files.get(id1)!.trashed = true;
    const id2 = await ensureFolder(deps.drive, { verrou }, 'ROOT', 'Y');
    expect(id2).not.toBe(id1);
    expect(drive.children('ROOT').filter((f) => f.name === 'Y')).toHaveLength(1);
  });

  it('fichier : un nouvel essai avec la même clé met à jour au lieu de recréer', async () => {
    const { deps, drive } = makeDeps();
    const up = (c: string) =>
      uploadFile(deps.drive, { name: 'BT_1.pdf', parentId: 'ROOT', mimeType: 'application/pdf', body: Readable.from([c]), cle: 'bt:w1' });
    const a = await up('V1');
    const b = await up('V2');
    expect(b.id).toBe(a.id);
    expect(drive.children('ROOT').filter((f) => f.name === 'BT_1.pdf')).toHaveLength(1);
    expect(drive.files.get(a.id)!.content).toBe('V2');
  });

  it('bon : échec après la copie du BT puis relance → un seul dossier et un seul BT', async () => {
    const { deps, drive } = makeDeps({ storage: { 'sources/w1/bon.pdf': { content: 'BT', contentType: 'application/pdf' } } });
    deps.verrou = fauxVerrou();
    const update = deps.updateWorkOrder;
    let echec = true;
    deps.updateWorkOrder = async (id, data) => {
      if (echec) {
        echec = false;
        throw Object.assign(new Error('indisponible'), { code: 503 });
      }
      return update(id, data);
    };
    await expect(syncWorkOrder(deps, 'w1', null, baseWo)).rejects.toThrow('indisponible');
    expect(await syncWorkOrder(deps, 'w1', null, baseWo)).toBe('synced');
    const dossiers = drive.children(drive.byPath('Erilia', '2026')!.id);
    expect(dossiers).toHaveLength(1);
    expect(drive.children(dossiers[0].id).map((f) => f.name).sort()).toEqual(['BT_123.pdf', 'Photos']);
  });
});

describe('sheet', () => {
  it('crée l’en-tête, ajoute puis met à jour une ligne sans toucher O/P', async () => {
    const { deps, sheets } = makeDeps();
    await upsertRow(deps.sheets, 'S', ['1'], ['1', 'a']);
    await upsertRow(deps.sheets, 'S', ['2'], ['2', 'b']);
    expect(await setCell(deps.sheets, 'S', '1', 14, 'lien')).toBe(true);
    const n = await upsertRow(deps.sheets, 'S', ['1'], ['1', 'c']);
    expect(n).toBe(2);
    expect(sheets.grid[0][0]).toBe('N° bon');
    expect(sheets.grid[0][15]).toBe('Devis');
    expect(sheets.grid[1].slice(0, 2)).toEqual(['1', 'c']);
    expect(sheets.grid[1][14]).toBe('lien');
    expect(sheets.grid[2].slice(0, 2)).toEqual(['2', 'b']);
    expect(await setCell(deps.sheets, 'S', '999', 10, 'x')).toBe(false);
  });
});

describe('syncWorkOrder', () => {
  it('création : dossier + Photos + fichier BT + écriture retour + ligne Suivi', async () => {
    const { deps, drive, sheets, woUpdates } = makeDeps({
      storage: { 'sources/w1/bon.pdf': { content: 'PDF-BON', contentType: 'application/pdf' } },
    });
    expect(await syncWorkOrder(deps, 'w1', null, baseWo)).toBe('synced');
    const folder = drive.byPath('Erilia', '2026', "123 - L'Oasis - Cannes")!;
    expect(folder).toBeDefined();
    expect(drive.byPath('Erilia', '2026', "123 - L'Oasis - Cannes", 'Photos')).toBeDefined();
    const bt = drive.byPath('Erilia', '2026', "123 - L'Oasis - Cannes", 'BT_123.pdf')!;
    expect(bt.content).toBe('PDF-BON');
    expect(woUpdates).toEqual([
      {
        driveFolderId: folder.id,
        driveFolderUrl: `https://drive.google.com/drive/folders/${folder.id}`,
        driveSourceFileId: bt.id,
        driveSourceFilePath: 'sources/w1/bon.pdf',
      },
    ]);
    expect(sheets.grid[1][0]).toBe('123');
    expect(sheets.grid[1][10]).toBe('À planifier');
    expect(sheets.grid[1][11]).toBe('Jean Dupont, u2');
    expect(sheets.grid[1][13]).toContain(folder.id);
  });

  it('ignore les écritures de ses propres champs (pas de boucle)', async () => {
    const { deps, drive } = makeDeps();
    const before = { ...baseWo };
    const after = { ...baseWo, driveFolderId: 'X', driveFolderUrl: 'u', driveSourceFileId: 'Y', updatedAt: 2 };
    expect(await syncWorkOrder(deps, 'w1', before, after)).toBe('skipped');
    expect(drive.calls).toHaveLength(0);
  });

  it('changement de ville : déplace / renomme le dossier existant sans copier à nouveau', async () => {
    const { deps, drive, workOrders } = makeDeps({
      storage: { 'sources/w1/bon.pdf': { content: 'PDF-BON', contentType: 'application/pdf' } },
    });
    await syncWorkOrder(deps, 'w1', null, baseWo);
    const synced = { ...baseWo, ...workOrders.get('w1') };
    const folderId = synced.driveFolderId!;
    const after = { ...synced, adresse: { rue: '1 rue A', ville: 'Nice' }, dateEmission: '2027-01-02' };
    const createsBefore = drive.calls.filter((c) => c.op === 'create').length;
    await syncWorkOrder(deps, 'w1', synced, after);
    const moved = drive.byPath('Erilia', '2027', "123 - L'Oasis - Nice")!;
    expect(moved.id).toBe(folderId);
    expect(drive.children(moved.id).map((f) => f.name).sort()).toEqual(['BT_123.pdf', 'Photos']);
    // seul le dossier "2027" est créé
    expect(drive.calls.filter((c) => c.op === 'create').length).toBe(createsBefore + 1);
  });

  it("un autre bon au même nom ne prend jamais le dossier d'un collègue (F20)", async () => {
    const { deps, drive, workOrders } = makeDeps();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    const dossierW1 = workOrders.get('w1')!.driveFolderId!;
    await syncWorkOrder(deps, 'w2', null, sansBt);
    const w2 = { ...sansBt, ...workOrders.get('w2') };
    expect(w2.driveFolderId).not.toBe(dossierW1);
    await syncWorkOrder(deps, 'w2', w2, { ...w2, bailleur: 'Zz' });
    expect(drive.files.get(dossierW1)!.parents).toEqual([drive.byPath('Erilia', '2026')!.id]);
    expect(drive.files.get(dossierW1)!.name).toBe("123 - L'Oasis - Cannes");
  });

  it("un dossier qui n'est pas celui du bon n'est jamais déplacé (F20)", async () => {
    const { deps, drive } = makeDeps();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    const mois = await (await import('./driveApi')).ensureFolderPath(deps.drive, {}, 'ROOT', ['Notes de frais', '2026', '03 - Mars']);
    await syncWorkOrder(deps, 'w3', { ...sansBt, driveFolderId: mois }, { ...sansBt, driveFolderId: mois, bailleur: 'Zz' });
    expect(drive.byPath('Notes de frais', '2026', '03 - Mars')?.id).toBe(mois);
  });

  it('dossier rendu par le verrou après un changement de bailleur : remis à sa place (F20)', async () => {
    const { deps, drive, workOrders } = makeDeps();
    deps.verrou = fauxVerrou();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    const dossier = workOrders.get('w1')!.driveFolderId!;
    // driveFolderId pas enregistré (échec d'écriture), puis bailleur changé
    await syncWorkOrder(deps, 'w1', sansBt, { ...sansBt, bailleur: 'Zz' });
    expect(workOrders.get('w1')!.driveFolderId).toBe(dossier);
    expect(drive.files.get(dossier)!.parents).toEqual([drive.byPath('Zz', '2026')!.id]);
  });

  it("un autre bon au même n° a sa propre ligne : celle du collègue n'est jamais écrasée (F21)", async () => {
    const { deps, sheets } = makeDeps();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    await syncWorkOrder(deps, 'w2', null, { ...sansBt, status: 'paye', locataire: { nom: 'Faux' } } as WorkOrderData);
    expect(sheets.grid[1][10]).toBe('À planifier');
    expect(sheets.grid[1][5]).not.toBe('Faux');
    expect(sheets.grid[1][16]).toBe('w1');
    expect(sheets.grid[2][16]).toBe('w2');
    // suppression de w2 : seule sa ligne est marquée
    await syncWorkOrder(deps, 'w2', { ...sansBt }, null);
    expect(sheets.grid[1][10]).toBe('À planifier');
    expect(sheets.grid[2][10]).toBe('Supprimé');
    expect(sheets.hidden).toContainEqual({ tab: 'Suivi', col: 16 });
  });

  it("un id de bon presque pareil (espace en plus) n'écrase pas la ligne du collègue (F21)", async () => {
    const { deps, sheets } = makeDeps();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    await syncWorkOrder(deps, 'w1 ', null, { ...sansBt, status: 'paye' } as WorkOrderData);
    expect(sheets.grid[1][10]).toBe('À planifier');
    expect(sheets.grid[2][16]).toBe('w1 ');
  });

  it("une nouvelle ligne est écrite d'un seul coup, id compris (F21)", async () => {
    const { deps, sheets } = makeDeps();
    let ecritures = 0;
    const update = sheets.api.spreadsheets.values.update;
    sheets.api.spreadsheets.values.update = async (p) => {
      ecritures++;
      return update(p);
    };
    await upsertRow(deps.sheets, 'S', ['=1+1'], ['1', 'a']);
    expect(ecritures).toBe(2); // en-tête + la ligne
    expect(sheets.grid[1][16]).toBe('=1+1'); // texte, jamais une formule
  });

  it('n° du bon corrigé : la même ligne est mise à jour (F21)', async () => {
    const { deps, sheets } = makeDeps();
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    await syncWorkOrder(deps, 'w1', sansBt, { ...sansBt, numeroBon: '124' });
    expect(sheets.grid[1][0]).toBe('124');
    expect(sheets.grid[2]).toBeUndefined();
  });

  it('suppression : statut "Supprimé" dans le Suivi', async () => {
    const { deps, sheets } = makeDeps();
    await syncWorkOrder(deps, 'w1', null, { ...baseWo, sourceFilePath: undefined });
    expect(await syncWorkOrder(deps, 'w1', baseWo, null)).toBe('deleted');
    expect(sheets.grid[1][10]).toBe('Supprimé');
  });
});

describe('syncReport', () => {
  const report: ReportData = {
    type: 'attestation',
    workOrderId: 'w1',
    numeroBon: '123',
    bailleur: 'Erilia',
    residence: "L'Oasis",
    adresse: { rue: '1 rue A', ville: 'Cannes' },
    dateIntervention: '2026-03-10',
    photoPaths: ['reports/r1/photos/1.jpg', 'reports/r1/photos/2.jpg'],
    pdfPath: 'reports/r1/report.pdf',
    status: 'finalise',
    updatedAt: 1,
  };

  it("document d'un bon introuvable : jamais rangé dans le dossier d'un autre bon au même nom (F20)", async () => {
    const storage = { 'reports/r9/report.pdf': { content: 'FAUX', md5: 'm9' } };
    const { deps, drive, workOrders } = makeDeps({ storage });
    await syncWorkOrder(deps, 'w1', null, { ...baseWo, sourceFilePath: undefined });
    const dossierW1 = workOrders.get('w1')!.driveFolderId!;
    await syncReport(deps, 'r9', null, { ...report, workOrderId: 'inconnu', photoPaths: [], pdfPath: 'reports/r9/report.pdf' });
    expect(drive.children(dossierW1).map((f) => f.name)).toEqual(['Photos']);
  });

  it("lien d'un document rangé sur la ligne de son bon, jamais sur celle d'un autre bon au même n° (F21)", async () => {
    const storage = { 'reports/r8/report.pdf': { content: 'V1', md5: 'm8' } };
    const { deps, sheets, workOrders } = makeDeps({ storage });
    const sansBt = { ...baseWo, sourceFilePath: undefined };
    await syncWorkOrder(deps, 'w1', null, sansBt);
    await syncWorkOrder(deps, 'w2', null, { ...sansBt, numeroBon: '999' });
    workOrders.set('w2', { ...sansBt, numeroBon: '999', ...workOrders.get('w2') });
    await syncReport(deps, 'r8', null, { ...report, workOrderId: 'w2', numeroBon: '123', photoPaths: [], pdfPath: 'reports/r8/report.pdf' });
    expect(sheets.grid[1][14] ?? '').toBe('');
    expect(sheets.grid[2][14]).toContain('https://drive/');
  });

  it('copie PDF + photos dans le dossier du bon, met à jour le Suivi, puis met à jour sans doublon', async () => {
    const storage = {
      'reports/r1/report.pdf': { content: 'V1', md5: 'm1' },
      'reports/r1/photos/1.jpg': { content: 'P1', contentType: 'image/jpeg' },
      'reports/r1/photos/2.jpg': { content: 'P2', contentType: 'image/jpeg' },
    };
    const { deps, drive, sheets, workOrders, reports } = makeDeps({ storage });
    workOrders.set('w1', { ...baseWo, sourceFilePath: undefined });

    expect(await syncReport(deps, 'r1', null, report)).toBe('synced');
    const dir = ['Erilia', '2026', "123 - L'Oasis - Cannes"];
    const pdf = drive.byPath(...dir, 'Attestation_123_2026-03-10.pdf')!;
    expect(pdf.content).toBe('V1');
    const photos = drive.children(drive.byPath(...dir, 'Photos')!.id).map((f) => f.name);
    expect(photos).toHaveLength(2);
    for (const n of photos) expect(n).toMatch(/^Attestation_2026-03-10_r1_[0-9a-f]{8}\.jpg$/);
    expect(reports.get('r1')).toMatchObject({ driveFileId: pdf.id, drivePdfMd5: 'm1' });
    expect(workOrders.get('w1')!.driveFolderId).toBeDefined();
    // ligne créée (le bon n'était pas encore dans le Suivi) avec le lien en colonne O
    expect(sheets.grid[1][0]).toBe('123');
    expect(sheets.grid[1][14]).toBe(`https://drive/${pdf.id}`);

    // PDF régénéré au même chemin : mise à jour du contenu du même fichier
    storage['reports/r1/report.pdf'] = { content: 'V2', md5: 'm2' };
    const synced = { ...report, ...reports.get('r1') };
    const after = { ...synced, status: 'envoye' as const, updatedAt: 2 };
    const filesBefore = drive.files.size;
    expect(await syncReport(deps, 'r1', synced, after)).toBe('synced');
    expect(drive.files.size).toBe(filesBefore);
    expect(drive.files.get(pdf.id)!.content).toBe('V2');

    // simple écriture retour : ignorée
    expect(await syncReport(deps, 'r1', after, { ...after, drivePdfMd5: 'm2', updatedAt: 3 })).toBe('skipped');
  });

  it('devis sans bon : rangé dans "Devis sans bon/<Année>/"', async () => {
    const { deps, drive, sheets } = makeDeps({ storage: { 'reports/r2/report.pdf': { content: 'D' } } });
    const devis: ReportData = { ...report, type: 'devis', workOrderId: null, numeroBon: '', photoPaths: [], pdfPath: 'reports/r2/report.pdf' };
    expect(await syncReport(deps, 'r2', null, devis)).toBe('synced');
    expect(drive.byPath('Devis sans bon', '2026', "Devis_L'Oasis_2026-03-10.pdf")).toBeDefined();
    expect(sheets.grid).toHaveLength(0);
  });

  it("ne copie jamais un fichier rangé hors du dossier du document", async () => {
    const storage = {
      'reports/r4/report.pdf': { content: 'V1', md5: 'm1' },
      'reports/r4/photos/1.jpg': { content: 'P1', contentType: 'image/jpeg' },
      'absences/u1/a1/arret.pdf': { content: 'SECRET', contentType: 'application/pdf' },
      'reports/r1/photos/1.jpg': { content: 'AUTRE', contentType: 'image/jpeg' },
    };
    const { deps, drive, workOrders } = makeDeps({ storage });
    workOrders.set('w1', { ...baseWo, sourceFilePath: undefined });
    const piege: ReportData = {
      ...report,
      pdfPath: 'reports/r4/report.pdf',
      photoPaths: ['reports/r4/photos/1.jpg', 'absences/u1/a1/arret.pdf', 'reports/r4/../r1/photos/1.jpg', 'reports/r1/photos/1.jpg'],
    };
    expect(await syncReport(deps, 'r4', null, piege)).toBe('synced');
    const contenus = [...drive.files.values()].map((f) => f.content);
    expect(contenus).toContain('P1');
    expect(contenus).not.toContain('SECRET');
    expect(contenus).not.toContain('AUTRE');
    // PDF hors du dossier : rien n'est copié
    expect(await syncReport(deps, 'r5', null, { ...report, pdfPath: 'absences/u1/a1/arret.pdf' })).toBe('skipped');
  });

  it('photo retirée puis nouvelle photo, deux documents le même jour : chaque photo copiée une fois', async () => {
    const storage = {
      'reports/r1/report.pdf': { content: 'V1', md5: 'm1' },
      'reports/r1/photos/1.jpg': { content: 'P1', contentType: 'image/jpeg' },
      'reports/r1/photos/2.jpg': { content: 'P2', contentType: 'image/jpeg' },
      'reports/r1/photos/3.jpg': { content: 'P3', contentType: 'image/jpeg' },
      'reports/r9/report.pdf': { content: 'W1', md5: 'w1' },
      'reports/r9/photos/1.jpg': { content: 'Q1', contentType: 'image/jpeg' },
    };
    const { deps, drive, workOrders, reports } = makeDeps({ storage });
    workOrders.set('w1', { ...baseWo, sourceFilePath: undefined });
    await syncReport(deps, 'r1', null, report);
    const synced = { ...report, ...reports.get('r1') };
    // photo 1 retirée, photo 3 ajoutée
    const after = { ...synced, photoPaths: ['reports/r1/photos/2.jpg', 'reports/r1/photos/3.jpg'], updatedAt: 2 };
    await syncReport(deps, 'r1', synced, after);
    // autre attestation du même bon, même jour
    await syncReport(deps, 'r9', null, { ...report, pdfPath: 'reports/r9/report.pdf', photoPaths: ['reports/r9/photos/1.jpg'] });
    const dossier = drive.byPath('Erilia', '2026', "123 - L'Oasis - Cannes", 'Photos')!;
    const contenus = drive.children(dossier.id).map((f) => f.content).sort();
    expect(contenus).toEqual(['P1', 'P2', 'P3', 'Q1']);
    // nouvelle synchro : aucun doublon
    await syncReport(deps, 'r1', { ...after, photoPaths: [] }, after);
    expect(drive.children(dossier.id)).toHaveLength(4);
  });

  it('PDF arrivé dans Storage après le document : copié à son arrivée', async () => {
    const storage: Record<string, { content: string; md5?: string; contentType?: string }> = {};
    const { deps, drive, workOrders } = makeDeps({ storage });
    workOrders.set('w1', { ...baseWo, sourceFilePath: undefined });
    const doc = { ...report, photoPaths: [] };
    expect(await syncReport(deps, 'r1', null, doc)).toBe('skipped'); // PDF pas encore là
    storage['reports/r1/report.pdf'] = { content: 'V1', md5: 'm1' };
    expect(await syncReportFile(deps, 'r1', doc, 'reports/r1/autre.pdf')).toBe('skipped');
    expect(await syncReportFile(deps, 'r1', doc, 'reports/r1/report.pdf')).toBe('synced');
    expect(drive.byPath('Erilia', '2026', "123 - L'Oasis - Cannes", 'Attestation_123_2026-03-10.pdf')?.content).toBe('V1');
    expect(await syncReportFile(deps, 'r1', null, 'reports/r1/report.pdf')).toBe('skipped');
  });

  it('brouillon sans PDF : rien', async () => {
    const { deps, drive } = makeDeps();
    expect(await syncReport(deps, 'r3', null, { ...report, pdfPath: undefined })).toBe('skipped');
    expect(drive.calls).toHaveLength(0);
  });
});

describe('syncExpense', () => {
  const expense: ExpenseData = {
    authorId: 'u1',
    authorName: 'Faux Nom', // ignoré : nom de la fiche users/u1,
    date: '2026-03-04',
    fournisseur: 'Leroy/Merlin',
    categorie: 'materiel',
    montantTTC: 12.5,
    montantTVA: 2.08,
    paymentMethod: 'avance_ouvrier',
    numeroBon: '123',
    photoPaths: ['expenses/u1/e1/1.jpg', 'expenses/u1/e1/2.pdf'],
    status: 'a_traiter',
    updatedAt: 1,
  };
  const storage = {
    'expenses/u1/e1/1.jpg': { content: 'T1', contentType: 'image/jpeg' },
    'expenses/u1/e1/2.pdf': { content: 'T2', contentType: 'application/pdf' },
  };
  const month = ['Notes de frais', '2026', '03 - Mars'];

  async function created() {
    const ctx = makeDeps({ storage: { ...storage } });
    expect(await syncExpense(ctx.deps, 'e1', null, expense)).toBe('synced');
    const synced: ExpenseData = { ...expense, ...ctx.expenses.get('e1') };
    return { ...ctx, synced };
  }

  it('création : tickets copiés et nommés, onglet Frais créé (ID masqué) avec la ligne', async () => {
    const { drive, sheets, synced } = await created();
    const f1 = drive.byPath(...month, '2026-03-04_Jean Dupont_LeroyMerlin_12,50€_A-REMBOURSER_1.jpg')!;
    const f2 = drive.byPath(...month, '2026-03-04_Jean Dupont_LeroyMerlin_12,50€_A-REMBOURSER_2.pdf')!;
    expect(f1.content).toBe('T1');
    expect(f2.content).toBe('T2');
    expect(synced).toMatchObject({ driveFileIds: [f1.id, f2.id], driveFileId: f1.id, driveFileUrl: `https://drive/${f1.id}` });
    const frais = sheets.tab('Frais');
    expect(frais[0]).toEqual([
      'Date', 'Ouvrier', 'Fournisseur', 'Catégorie', 'Montant TTC', 'TVA', 'Payé par', 'À rembourser',
      'Statut', 'Remboursé le', 'N° bon', 'Notes', 'Lien Drive', 'ID',
    ]);
    expect(frais[1]).toEqual([
      '2026-03-04', 'Jean Dupont', 'Leroy/Merlin', 'Matériel', 12.5, 2.08, "Avancé par l'ouvrier", 12.5,
      'À traiter', '', '123', '', `https://drive/${f1.id}`, 'e1',
    ]);
    expect(sheets.hidden).toEqual([{ tab: 'Frais', col: 13 }]);
    expect(sheets.grid).toHaveLength(0); // onglet Suivi non touché
  });

  it('écriture retour ignorée ; statut seul : ligne mise à jour sans appel Drive', async () => {
    const { deps, drive, sheets, synced } = await created();
    expect(await syncExpense(deps, 'e1', expense, { ...synced, updatedAt: 2 })).toBe('skipped');
    const calls = drive.calls.length;
    const after = { ...synced, status: 'rembourse' as const, rembourseLe: '2026-04-01', updatedAt: 3 };
    expect(await syncExpense(deps, 'e1', synced, after)).toBe('synced');
    expect(drive.calls.length).toBe(calls);
    expect(sheets.tab('Frais')).toHaveLength(2);
    expect(sheets.tab('Frais')[1].slice(7, 10)).toEqual([0, 'Remboursé', '2026-04-01']);
  });

  it('changement de date / montant : fichiers renommés et déplacés, sans doublon ; ticket retiré à la corbeille', async () => {
    const { deps, drive, synced, expenses } = await created();
    const [id1, id2] = synced.driveFileIds!;
    const after = { ...synced, date: '2026-04-02', montantTTC: 20, photoPaths: ['expenses/u1/e1/1.jpg'], updatedAt: 2 };
    const filesBefore = drive.files.size;
    expect(await syncExpense(deps, 'e1', synced, after)).toBe('synced');
    const moved = drive.byPath('Notes de frais', '2026', '04 - Avril', '2026-04-02_Jean Dupont_LeroyMerlin_20,00€_A-REMBOURSER.jpg')!;
    expect(moved.id).toBe(id1);
    expect(drive.files.get(id2)!.trashed).toBe(true);
    expect(drive.files.size).toBe(filesBefore + 1); // seul le dossier "04 - Avril" est créé
    expect(expenses.get('e1')!.driveFileIds).toEqual([id1]);
  });

  it('suppression : ligne marquée "Supprimé"', async () => {
    const { deps, sheets, synced } = await created();
    expect(await syncExpense(deps, 'e1', synced, null)).toBe('deleted');
    expect(sheets.tab('Frais')[1][8]).toBe('Supprimé');
  });
});
