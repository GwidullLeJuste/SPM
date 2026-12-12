import { Readable } from 'stream';
import { clearDriveCaches, ensureFolderPath } from './driveApi';
import { clearSheetCaches, setCell, upsertRow } from './sheet';
import { ReportData, SyncDeps, WorkOrderData, syncReport, syncWorkOrder } from './sync';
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
        return { data: { ...f, driveId: 'SHARED' } };
      },
      list: async (p: { q: string; supportsAllDrives?: boolean; includeItemsFromAllDrives?: boolean }) => {
        this.calls.push({ op: 'list', params: p });
        const parent = /'((?:[^'\\]|\\.)*)' in parents/.exec(p.q)?.[1];
        const name = /name = '((?:[^'\\]|\\.)*)'/.exec(p.q)?.[1];
        let res = [...this.files.values()].filter((f) => !f.trashed);
        if (parent) res = res.filter((f) => f.parents.includes(unescapeQ(parent)));
        if (name !== undefined) res = res.filter((f) => f.name === unescapeQ(name));
        if (p.q.includes(`mimeType = '${FOLDER_MIME}'`)) res = res.filter((f) => f.mimeType === FOLDER_MIME);
        if (p.q.includes(`mimeType != '${FOLDER_MIME}'`)) res = res.filter((f) => f.mimeType !== FOLDER_MIME);
        return { data: { files: res.map((f) => ({ id: f.id, name: f.name })) } };
      },
      create: async (p: {
        requestBody: { name: string; mimeType?: string; parents: string[] };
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
        };
        if (p.media) f.content = await readAll(p.media.body);
        this.files.set(id, f);
        return { data: { id, webViewLink: `https://drive/${id}` } };
      },
      update: async (p: {
        fileId: string;
        requestBody?: { name?: string };
        addParents?: string;
        removeParents?: string;
        media?: { mimeType: string; body: unknown };
        supportsAllDrives?: boolean;
      }) => {
        this.calls.push({ op: 'update', params: p });
        const f = this.files.get(p.fileId);
        if (!f) throw Object.assign(new Error('not found'), { response: { status: 404 } });
        if (p.requestBody?.name) f.name = p.requestBody.name;
        if (p.removeParents) f.parents = f.parents.filter((x) => !p.removeParents!.split(',').includes(x));
        if (p.addParents) f.parents.push(p.addParents);
        if (p.media) f.content = await readAll(p.media.body);
        return { data: { id: f.id, webViewLink: `https://drive/${f.id}` } };
      },
    },
  };
}

class FakeSheets {
  grid: string[][] = [];
  private cell(ref: string): [number, number] {
    const m = /^([A-Z]+)(\d+)$/.exec(ref)!;
    let col = 0;
    for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
    return [Number(m[2]) - 1, col - 1];
  }
  api = {
    spreadsheets: {
      get: async () => ({ data: { sheets: [{ properties: { title: 'Suivi' } }] } }),
      values: {
        get: async (p: { range: string }) => {
          expect(p.range).toBe("'Suivi'!A:A");
          const values = this.grid.map((r) => (r[0] ? [r[0]] : []));
          while (values.length && !values[values.length - 1].length) values.pop();
          return { data: { values } };
        },
        // USER_ENTERED : comme Sheets, l'apostrophe de tête force le texte et n'est pas stockée.
        update: async (p: { range: string; valueInputOption: string; requestBody: { values: string[][] } }) => {
          const [, a1] = p.range.split('!');
          const [start] = a1.split(':');
          const [r0, c0] = this.cell(start);
          p.requestBody.values.forEach((row, i) => {
            const target = (this.grid[r0 + i] ??= []);
            row.forEach(
              (v, j) => (target[c0 + j] = p.valueInputOption === 'USER_ENTERED' && v.startsWith("'") ? v.slice(1) : v),
            );
          });
          for (let i = 0; i < this.grid.length; i++) this.grid[i] ??= [];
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
    userNames: async (uids) => uids.map((u) => ({ u1: 'Jean' } as Record<string, string>)[u] ?? u),
    log: { info: () => undefined, warn: () => undefined, error: () => undefined },
    now: () => NOW,
  };
  return { deps, drive, sheets, workOrders, reports, woUpdates };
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
    expect(sheets.grid[1][11]).toBe('Jean, u2');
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
    expect(drive.children(drive.byPath(...dir, 'Photos')!.id).map((f) => f.name).sort()).toEqual([
      'Attestation_2026-03-10_1.jpg',
      'Attestation_2026-03-10_2.jpg',
    ]);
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

  it('brouillon sans PDF : rien', async () => {
    const { deps, drive } = makeDeps();
    expect(await syncReport(deps, 'r3', null, { ...report, pdfPath: undefined })).toBe('skipped');
    expect(drive.calls).toHaveLength(0);
  });
});
