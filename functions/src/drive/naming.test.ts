import {
  SHEET_HEADERS,
  buildSheetRow,
  changedFields,
  columnLetter,
  devisSansBonFolderPath,
  escapeDriveQuery,
  fileExtension,
  findRowIndex,
  folderKeyChanged,
  formatRdv,
  isTransientError,
  photoFileName,
  reportPdfName,
  sanitizeName,
  sourceFileName,
  statusLabel,
  WORK_ORDER_SERVER_FIELDS,
  workOrderFolderName,
  workOrderFolderPath,
  yearOf,
} from './naming';

const NOW = new Date('2026-06-15T10:00:00Z');

describe('sanitizeName', () => {
  it('supprime / et \\, compacte les espaces et trim', () => {
    expect(sanitizeName('  12/34\\5   Les  Pins ')).toBe('12345 Les Pins');
  });
  it('coupe à 100 caractères', () => {
    const s = sanitizeName('a'.repeat(150));
    expect(s).toHaveLength(100);
  });
  it('utilise la valeur de repli si vide', () => {
    expect(sanitizeName('  / ', 'X')).toBe('X');
    expect(sanitizeName(undefined)).toBe('Sans nom');
  });
  it('supprime les caractères de contrôle', () => {
    expect(sanitizeName('a\nb\tc')).toBe('a b c');
  });
});

describe('escapeDriveQuery', () => {
  it('échappe apostrophes et antislashs', () => {
    expect(escapeDriveQuery("L'Oasis")).toBe("L\\'Oasis");
    expect(escapeDriveQuery('a\\b')).toBe('a\\\\b');
  });
});

describe('dossiers', () => {
  const wo = {
    bailleur: 'Erilia',
    numeroBon: 'BT-2026/001',
    residence: "L'Oasis",
    adresse: { ville: 'Cannes' },
    dateEmission: '2025-12-30',
  };
  it('nom de dossier du bon', () => {
    expect(workOrderFolderName(wo)).toBe("BT-2026001 - L'Oasis - Cannes");
  });
  it('omet les parties vides', () => {
    expect(workOrderFolderName({ numeroBon: '42', residence: '', adresse: { ville: 'Nice' } })).toBe('42 - Nice');
  });
  it('chemin Bailleur/Année/Dossier, année = dateEmission', () => {
    expect(workOrderFolderPath(wo, NOW)).toEqual(['Erilia', '2025', "BT-2026001 - L'Oasis - Cannes"]);
  });
  it('année courante si dateEmission absente, bailleur de repli', () => {
    expect(workOrderFolderPath({ numeroBon: '1' }, NOW)).toEqual(['Bailleur inconnu', '2026', '1']);
  });
  it('devis sans bon', () => {
    expect(devisSansBonFolderPath('2024-03-02', NOW)).toEqual(['Devis sans bon', '2024']);
    expect(yearOf('nimporte', NOW)).toBe('2026');
  });
  it('folderKeyChanged', () => {
    expect(folderKeyChanged(null, wo)).toBe(true);
    expect(folderKeyChanged(wo, { ...wo })).toBe(false);
    expect(folderKeyChanged(wo, { ...wo, adresse: { ville: 'Nice' } })).toBe(true);
    expect(folderKeyChanged(wo, { ...wo, dateEmission: '2026-01-01' })).toBe(true);
  });
});

describe('noms de fichiers', () => {
  it('fichier d’origine', () => {
    expect(fileExtension('sources/x/bon.PDF')).toBe('pdf');
    expect(fileExtension('sources/x/bon', 'image/jpeg')).toBe('jpg');
    expect(sourceFileName('123', 'sources/x/scan.jpeg')).toBe('BT_123.jpeg');
  });
  it('PDF attestation / devis', () => {
    const base = { workOrderId: 'w1', numeroBon: '123', residence: 'Les Pins', dateIntervention: '2026-05-04' };
    expect(reportPdfName({ ...base, type: 'attestation' }, NOW)).toBe('Attestation_123_2026-05-04.pdf');
    expect(reportPdfName({ ...base, type: 'devis' }, NOW)).toBe('Devis_123_2026-05-04.pdf');
    expect(reportPdfName({ ...base, type: 'devis', workOrderId: null }, NOW)).toBe('Devis_Les Pins_2026-05-04.pdf');
  });
  it('photos', () => {
    const r = { type: 'attestation' as const, workOrderId: 'w', dateIntervention: '2026-05-04' };
    expect(photoFileName(r, 'abcdef123', 'reports/abcdef123/photos/a.jpg', NOW)).toMatch(
      /^Attestation_2026-05-04_abcdef_[0-9a-f]{8}\.jpg$/,
    );
    expect(
      photoFileName({ ...r, type: 'devis', workOrderId: null, residence: 'Pins' }, 'r2', 'reports/r2/photos/a.jpg', NOW),
    ).toMatch(/^Devis_Pins_2026-05-04_r2_[0-9a-f]{8}\.jpg$/);
  });
  it('photos : noms uniques et stables', () => {
    const r = { type: 'attestation' as const, workOrderId: 'w', dateIntervention: '2026-05-04' };
    const a = photoFileName(r, 'docA', 'reports/docA/photos/1.jpg', NOW);
    // même nom à chaque synchro
    expect(photoFileName(r, 'docA', 'reports/docA/photos/1.jpg', NOW)).toBe(a);
    // deux documents du même type, même bon, même jour : pas de collision
    expect(photoFileName(r, 'docB', 'reports/docB/photos/1.jpg', NOW)).not.toBe(a);
    // photo retirée : la suivante garde son nom, une nouvelle photo a un nom neuf
    const b = photoFileName(r, 'docA', 'reports/docA/photos/2.jpg', NOW);
    const c = photoFileName(r, 'docA', 'reports/docA/photos/3.jpg', NOW);
    expect(new Set([a, b, c]).size).toBe(3);
  });
});

describe('changedFields', () => {
  it('ignore les champs serveur', () => {
    expect(
      changedFields({ a: 1, updatedAt: 1 }, { a: 1, updatedAt: 2, driveFolderId: 'x' }, WORK_ORDER_SERVER_FIELDS),
    ).toEqual([]);
  });
  it('détecte les changements profonds', () => {
    expect(changedFields({ adresse: { ville: 'A', rue: 'r' } }, { adresse: { rue: 'r', ville: 'B' } })).toEqual([
      'adresse',
    ]);
    expect(changedFields({ adresse: { ville: 'A', rue: 'r' } }, { adresse: { rue: 'r', ville: 'A' } })).toEqual([]);
  });
});

describe('Google Sheet', () => {
  it('statuts en français', () => {
    expect(statusLabel('a_planifier')).toBe('À planifier');
    expect(statusLabel('facture')).toBe('Facturé');
    expect(statusLabel('toString')).toBe("'toString");
    expect(formatRdv({ start: NaN, end: 1 })).toBe('');
    expect(formatRdv({ start: 1e300, end: 1 })).toBe('');
    expect(statusLabel('devis_a_faire')).toBe('Devis à faire');
    // Statut inconnu écrit par l'appli : jamais lu comme une formule par Sheets
    expect(statusLabel('=IMPORTXML("https://x","//a")')).toBe(`'=IMPORTXML("https://x","//a")`);
  });
  it('lettres de colonnes', () => {
    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(15)).toBe('P');
    expect(columnLetter(26)).toBe('AA');
    expect(SHEET_HEADERS).toHaveLength(17);
  });
  it('formatRdv en heure de Paris', () => {
    const start = Date.parse('2026-07-01T07:30:00Z'); // 09:30 Paris (été)
    expect(formatRdv({ start, end: start + 3600_000 })).toBe('01/07/2026 09:30–10:30');
    expect(formatRdv(null)).toBe('');
  });
  it('construit la ligne A..N', () => {
    const row = buildSheetRow(
      {
        numeroBon: '00123',
        bailleur: 'Erilia',
        residence: 'Les Pins',
        adresse: { rue: '1 rue A', codePostal: '06400', ville: 'Cannes' },
        locataire: { nom: 'Dupont', telephone: '0601020304' },
        objet: '=HYPERLINK("x")',
        dateEmission: '2026-01-02',
        dateEcheance: null,
        status: 'planifie',
        rdv: null,
      },
      ['Jean', 'Paul'],
      'https://drive.google.com/drive/folders/F',
    );
    expect(row).toEqual([
      "'00123",
      "'Erilia",
      "'Les Pins",
      "'1 rue A 06400",
      "'Cannes",
      "'Dupont",
      "'0601020304",
      '\'=HYPERLINK("x")',
      '2026-01-02',
      '',
      'Planifié',
      "'Jean, Paul",
      '',
      'https://drive.google.com/drive/folders/F',
    ]);
  });
  it('findRowIndex ignore l’en-tête', () => {
    const col = [['N° bon'], ['1'], [], ['123']];
    expect(findRowIndex(col, '123')).toBe(3);
    // clé exacte : un id « 123 » avec une espace n'est pas la ligne « 123 » (F21)
    expect(findRowIndex([['ID'], ['123']], '123 ')).toBe(-1);
    expect(findRowIndex([['ID'], ['123 ']], '123')).toBe(-1);
    expect(findRowIndex(col, 'N° bon')).toBe(-1);
    expect(findRowIndex(col, '')).toBe(-1);
  });
});

describe('isTransientError', () => {
  it('reconnaît les erreurs transitoires', () => {
    expect(isTransientError({ response: { status: 503 } })).toBe(true);
    expect(isTransientError({ code: 429 })).toBe(true);
    expect(isTransientError({ code: 'ECONNRESET' })).toBe(true);
    expect(isTransientError({ code: 14 })).toBe(true); // gRPC UNAVAILABLE
    expect(isTransientError({ response: { status: 403 }, errors: [{ reason: 'userRateLimitExceeded' }] })).toBe(true);
  });
  it('rejette les erreurs définitives', () => {
    expect(isTransientError({ response: { status: 404 } })).toBe(false);
    expect(isTransientError({ response: { status: 403 }, errors: [{ reason: 'insufficientFilePermissions' }] })).toBe(
      false,
    );
    expect(isTransientError({ code: 5 })).toBe(false); // gRPC NOT_FOUND
    expect(isTransientError(new Error('boom'))).toBe(false);
    expect(isTransientError(null)).toBe(false);
  });
});

describe('notes de frais', () => {
  const { expenseFolderPath, expenseFileName, formatMontant, montantARembourser } = jest.requireActual('./naming');
  it('dossier Année / MM - Mois', () => {
    expect(expenseFolderPath('2026-08-31', NOW)).toEqual(['Notes de frais', '2026', '08 - Août']);
    expect(expenseFolderPath(undefined, NOW)).toEqual(['Notes de frais', '2026', '06 - Juin']);
  });
  it('nom de fichier', () => {
    const e = { date: '2026-02-01', authorName: 'Paul', fournisseur: 'Total', montantTTC: 50, paymentMethod: 'carte_societe' };
    expect(expenseFileName(e, 'x/1.jpg', 0, 1, 'image/jpeg', NOW)).toBe('2026-02-01_Paul_Total_50,00€_CARTE.jpg');
    expect(expenseFileName(e, 'x/2', 1, 3, 'application/pdf', NOW)).toBe('2026-02-01_Paul_Total_50,00€_CARTE_2.pdf');
    expect(expenseFileName({ ...e, nature: 'bon_livraison', montantTTC: 0 }, 'x/1.pdf', 0, 1, 'application/pdf', NOW)).toBe(
      '2026-02-01_Paul_Total_BON-LIVRAISON.pdf',
    );
    expect(formatMontant(3.456)).toBe('3,46');
  });
  it('ligne du suivi pour un bon de livraison : ni montant ni paiement', () => {
    const { buildExpenseRow } = jest.requireActual('./naming');
    const row = buildExpenseRow(
      'e1',
      { nature: 'bon_livraison', date: '2026-02-01', authorName: 'Paul', fournisseur: 'Point P', montantTTC: 0, paymentMethod: 'carte_societe', status: 'a_traiter' },
      'https://drive/x',
    );
    expect(row[3]).toBe('Bon de livraison');
    expect(row.slice(4, 8)).toEqual(['', '', '', '']);
    expect(row[12]).toBe('https://drive/x');
    expect(String(row[13])).toContain('e1');
  });
  it('montant à rembourser', () => {
    expect(montantARembourser({ paymentMethod: 'avance_ouvrier', status: 'valide', montantTTC: 9 })).toBe(9);
    expect(montantARembourser({ paymentMethod: 'avance_ouvrier', status: 'rembourse', montantTTC: 9 })).toBe(0);
    expect(montantARembourser({ paymentMethod: 'carte_societe', status: 'a_traiter', montantTTC: 9 })).toBe(0);
  });
});
