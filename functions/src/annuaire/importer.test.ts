import {
  buildImport,
  extractData,
  extractDataArrayText,
  formatSummary,
  frDateToIso,
  mapDocType,
  mapEntry,
  villeFromAddr,
} from './importer';

const DATA = [
  {
    cat: 'Résidences',
    n: 'Les Tilleuls',
    sub: 'Agence Test · Gestionnaire Exemple',
    addr: '1 rue des Essais, 00000 Testville',
    tels: [{ l: 'Gardien', n: '06 00 00 00 09' }],
    mail: '',
    codes: [{ l: 'Bât A', c: '1234' }],
    docs: [{ t: 'BT', n: 'BT 2026 000010', d: '02/01/2026', o: 'Porte hall', f: 'docs/BT-2026-000010.pdf' }],
  },
  {
    cat: 'Résidences',
    n: 'Les Tilleuls',
    sub: 'Homonyme',
    addr: '9 rue Autre, 11111 Autreville',
    tels: [],
    codes: [],
    docs: [],
  },
  {
    cat: 'Locataires',
    n: 'M. Exemple',
    sub: 'Bât A · 2e · Logt 21 · Les Tilleuls · Gestionnaire Exemple',
    addr: '1 rue des Essais, 00000 Testville',
    tels: [{ l: 'Appeler', n: '06 00 00 00 01' }],
    codes: [{ l: 'Bât A', c: '1234' }],
    docs: [
      { t: 'BT', n: 'BT 2026 000011', d: '05/03/2026', o: 'Fuite "évier" [cuisine]', f: 'docs/BT-2026-000011.pdf' },
      { t: 'Attestation', n: 'Attestation 000011', d: '06/03/2026', o: '', f: 'docs/Att-000011.pdf' },
      { t: 'Devis', n: 'Devis BT 2026 000011', d: '31/02/2026', o: 'Serrure', f: 'docs/Devis-000011.pdf' },
    ],
  },
  {
    cat: 'Locataires',
    n: 'm. exemple',
    sub: '',
    addr: '1 rue des Essais, 00000 TESTVILLE',
    tels: [{ l: 'Appeler', n: '+33 6 00 00 00 01' }, { l: 'Fixe', n: '04 00 00 00 02' }],
    codes: [{ l: 'bat a', c: '5678' }],
    docs: [],
  },
  { cat: 'Inconnue', n: 'Truc', sub: '', addr: '', tels: [], codes: [], docs: [] },
];

const html = (data: unknown) =>
  `<!doctype html><html><head><script>
  // commentaire avec [crochets] et "guillemets"
  const OTHER = [1,2];
  const DATA=${JSON.stringify(data)};
  function f(){ return DATA.filter(x => x.cat === "]"); }
  </script></head><body>[ ]</body></html>`;

describe('extractData', () => {
  it('extrait le tableau en respectant les chaînes', () => {
    const tricky = [{ n: 'a ] } [ { "b"', sub: "l'apostrophe", addr: 'back\\slash' }];
    expect(extractData(html(tricky))).toEqual(tricky);
  });
  it('accepte des espaces autour du =', () => {
    expect(extractDataArrayText('<script>let DATA = [ {"n":"x"} ] ;</script>')).toBe('[ {"n":"x"} ]');
  });
  it('erreurs explicites', () => {
    expect(() => extractData('<html></html>')).toThrow(/introuvable/);
    expect(() => extractData('const DATA=[{"n":"x"}')).toThrow(/non terminé/);
    expect(() => extractData("const DATA=[{n:'x'}]")).toThrow(/JSON/);
  });
});

describe('conversions', () => {
  it('frDateToIso', () => {
    expect(frDateToIso('05/03/2026')).toBe('2026-03-05');
    expect(frDateToIso('5/3/26')).toBe('2026-03-05');
    expect(frDateToIso('2026-03-05')).toBe('2026-03-05');
    expect(frDateToIso('31/02/2026')).toBeUndefined();
    expect(frDateToIso('')).toBeUndefined();
  });
  it('villeFromAddr', () => {
    expect(villeFromAddr('1 rue des Essais, 00000 Testville')).toBe('Testville');
    expect(villeFromAddr('1 rue des Essais, 00000 Saint-Test-sur-Mer')).toBe('Saint-Test-sur-Mer');
    expect(villeFromAddr('1 rue X, Testville')).toBe('Testville');
    expect(villeFromAddr('')).toBe('');
  });
  it('mapDocType', () => {
    expect(mapDocType('BT')).toBe('BT');
    expect(mapDocType('Devis')).toBe('Devis');
    expect(mapDocType('BPU')).toBe('BPU');
    expect(mapDocType('Attestation')).toBeNull();
    expect(mapDocType('Facture')).toBe('Autre');
  });
  it('mapEntry ignore les attestations et prépare les envois', () => {
    const m = mapEntry(DATA[2]);
    if (!('id' in m)) throw new Error('attendu');
    expect(m.id).toBe('locataires-m-exemple-testville');
    expect(m.patch.docs!.map((d) => d.numero)).toEqual(['BT 2026 000011', 'Devis BT 2026 000011']);
    expect(m.patch.docs![0]).toMatchObject({ date: '2026-03-05', storagePath: 'annuaire/locataires-m-exemple-testville/BT-2026-000011.pdf' });
    expect(m.patch.docs![1].date).toBeUndefined();
    expect(m.skipped).toEqual([expect.objectContaining({ reason: expect.stringMatching(/attestation/) })]);
    expect(m.uploads).toHaveLength(2);
  });
});

describe('buildImport', () => {
  const r = buildImport(DATA, 1000);

  it('dédoublonne sur (cat, nom, ville) en gardant les homonymes d\'autres villes', () => {
    expect(r.contacts.map((c) => c.id)).toEqual([
      'locataires-m-exemple-testville',
      'residences-les-tilleuls-autreville',
      'residences-les-tilleuls-testville',
    ]);
    expect(r.duplicatesMerged).toBe(1);
    expect(r.countsByCategory).toEqual({ Locataires: 1, 'Résidences': 2 });
  });

  it('fusionne téléphones et codes sans doublon', () => {
    const t = r.contacts.find((c) => c.cat === 'Locataires')!;
    expect(t.tels.map((x) => x.numero)).toEqual(['06 00 00 00 01', '04 00 00 00 02']);
    expect(t.codes).toEqual([{ label: 'Bât A', code: '5678' }]);
    expect(t.docs.some((d) => /attest/i.test(d.numero))).toBe(false);
  });

  it('relie le locataire à la résidence de la même ville', () => {
    const t = r.contacts.find((c) => c.cat === 'Locataires')!;
    expect(t.residenceContactId).toBe('residences-les-tilleuls-testville');
    expect(t.residence).toBe('Les Tilleuls');
    expect(r.linkedTenants).toBe(1);
  });

  it('searchText, ignorés et résumé', () => {
    const res = r.contacts.find((c) => c.id === 'residences-les-tilleuls-testville')!;
    expect(res.searchText).toContain('1234');
    expect(res.searchText).toContain('porte hall');
    expect(r.skipped.map((s) => s.reason)).toEqual([expect.stringMatching(/attestation/), 'catégorie inconnue']);
    expect(r.uploads).toHaveLength(3);
    const summary = formatSummary(r, { missingFiles: ['docs/x.pdf'] });
    expect(summary).toContain('Fiches : 3');
    expect(summary).toContain('Documents à envoyer dans Storage : 3');
    expect(summary).toContain('docs/x.pdf');
  });

  it('est déterministe (relançable)', () => {
    expect(buildImport(DATA, 1000)).toEqual(r);
  });
});
