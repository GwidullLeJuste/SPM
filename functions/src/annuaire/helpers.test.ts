import type { Contact } from '../partage/models';
import {
  buildSearchText,
  contactIdFor,
  findMatch,
  formatBatEtageLogt,
  formatPhone,
  mergeCodes,
  mergeContact,
  mergePhones,
  normaliseKey,
  parseBatEtageLogt,
  phoneDigits,
  residenceKey,
  streetOnly,
  upsertDoc,
  villeKey,
} from './helpers';

const contact = (over: Partial<Contact>): Contact => ({
  id: 'x',
  cat: 'Résidences',
  nom: 'Les Tilleuls',
  sub: '',
  adresse: '',
  ville: 'Testville',
  tels: [],
  codes: [],
  docs: [],
  searchText: '',
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('normalisation', () => {
  it('normaliseKey enlève accents, casse et ponctuation', () => {
    expect(normaliseKey('  Résidence  LES Élégants-Œillets ')).toBe('residence les elegants oeillets');
    expect(normaliseKey(undefined)).toBe('');
  });
  it('residenceKey ignore le préfixe Résidence', () => {
    expect(residenceKey('Résidence Les Pins')).toBe(residenceKey('LES PINS'));
    expect(residenceKey('Résidence')).toBe('residence');
  });
  it('villeKey ignore CEDEX et St/Saint', () => {
    expect(villeKey('ST-VILLE CEDEX 2')).toBe(villeKey('Saint Ville'));
  });
  it('contactIdFor est déterministe', () => {
    expect(contactIdFor('Résidences', 'Résidence Les Pins', 'Testville')).toBe('residences-les-pins-testville');
    expect(contactIdFor('Résidences', 'les pins', 'TESTVILLE')).toBe('residences-les-pins-testville');
  });
});

describe('téléphones', () => {
  it('phoneDigits ramène +33 au format national', () => {
    expect(phoneDigits('+33 6 00 00 00 01')).toBe('0600000001');
    expect(phoneDigits('0033600000001')).toBe('0600000001');
    expect(phoneDigits('06.00.00.00.01')).toBe('0600000001');
  });
  it('formatPhone', () => {
    expect(formatPhone('0600000001')).toBe('06 00 00 00 01');
    expect(formatPhone('123')).toBe('123');
  });
  it('mergePhones sans doublon (chiffres seulement)', () => {
    const out = mergePhones(
      [{ label: 'Gardien', numero: '06 00 00 00 01' }],
      [
        { label: 'Appeler', numero: '+33600000001' },
        { label: 'Appeler', numero: '04 00 00 00 02' },
        { label: '', numero: '' },
      ],
    );
    expect(out).toEqual([
      { label: 'Gardien', numero: '06 00 00 00 01' },
      { label: 'Appeler', numero: '04 00 00 00 02' },
    ]);
  });
});

describe('codes', () => {
  it('met à jour un code au même libellé, sans doublon', () => {
    const out = mergeCodes(
      [
        { label: 'Bât A', code: '1111' },
        { label: 'Portail', code: '2222' },
      ],
      [
        { label: 'bat a', code: '3333' },
        { label: 'Portail', code: '2222' },
        { label: '', code: '2222' },
        { label: 'Garage', code: '4444' },
        { label: 'Vide', code: '' },
      ],
    );
    expect(out).toEqual([
      { label: 'Bât A', code: '3333' },
      { label: 'Portail', code: '2222' },
      { label: 'Garage', code: '4444' },
    ]);
  });
});

describe('documents', () => {
  it('upsertDoc dédoublonne par numéro et remplace', () => {
    let docs = upsertDoc([], { type: 'BT', numero: 'BT 100', storagePath: 'sources/a/bt.pdf', date: '2026-01-01' });
    docs = upsertDoc(docs, { type: 'BT', numero: 'bt  100', storagePath: 'sources/a/bt2.pdf', objet: 'Fuite' });
    docs = upsertDoc(docs, { type: 'Devis', numero: 'Devis 100', storagePath: 'reports/r/report.pdf', date: '2026-02-01' });
    expect(docs).toEqual([
      { type: 'Devis', numero: 'Devis 100', storagePath: 'reports/r/report.pdf', date: '2026-02-01' },
      { type: 'BT', numero: 'bt  100', storagePath: 'sources/a/bt2.pdf', date: '2026-01-01', objet: 'Fuite' },
    ]);
  });
  it('refuse toute attestation', () => {
    const docs = upsertDoc([], { type: 'Autre', numero: 'Attestation 100', storagePath: 'x/a.pdf' });
    expect(docs).toEqual([]);
    const docs2 = upsertDoc([], { type: 'Autre', numero: 'Doc', storagePath: 'x/Attestation_100.pdf' });
    expect(docs2).toEqual([]);
  });
});

describe('parseBatEtageLogt', () => {
  it.each([
    ['12 avenue des Fleurs, Bât B, Apt 34', { bat: 'B', logt: '34' }],
    ['3 rue X, Bâtiment 2, 3ème étage, logt 305', { bat: '2', etage: '3', logt: '305' }],
    ['Bat. C - Ét. 1 - Logement n°12', { bat: 'C', etage: '1', logt: '12' }],
    ['5 bd Y, RDC, porte 4', { etage: 'RDC', logt: '4' }],
    ['Bâtiment Les Lilas', {}],
    ['', {}],
  ])('%s', (rue, expected) => {
    expect(parseBatEtageLogt(rue)).toEqual(expected);
  });
  it('formatBatEtageLogt', () => {
    expect(formatBatEtageLogt({ bat: 'B', etage: '1', logt: '34' })).toBe('Bât B · 1er étage · Logt 34');
    expect(formatBatEtageLogt({ etage: '3' })).toBe('3e étage');
    expect(formatBatEtageLogt({})).toBe('');
  });
  it('streetOnly retire bât/étage/logt', () => {
    expect(streetOnly('12 avenue des Fleurs, Bât B, Apt 34')).toBe('12 avenue des Fleurs');
    expect(streetOnly('12 avenue des Fleurs, Quartier Nord')).toBe('12 avenue des Fleurs, Quartier Nord');
  });
});

describe('buildSearchText', () => {
  it('contient nom, sub, téléphones, codes et documents sans accents', () => {
    const t = buildSearchText(
      contact({
        nom: 'Résidence Été',
        sub: 'Agence Nord',
        adresse: '1 rue A, 00000 Testville',
        bailleur: 'Bailleur Test',
        tels: [{ label: 'Gardien', numero: '06 00 00 00 01' }],
        codes: [{ label: 'Bât A', code: '9178' }],
        docs: [{ type: 'BT', numero: 'BT 2026 000001', objet: 'Fuite évier', storagePath: 'x' }],
      }),
    );
    expect(t).toContain('residence ete');
    expect(t).toContain('0600000001');
    expect(t).toContain('bat a 9178');
    expect(t).toContain('2026000001');
    expect(t).toContain('fuite evier');
    expect(t).toContain('bailleur test');
    expect(t).not.toMatch(/[éÉ]/);
  });
});

describe('findMatch', () => {
  const a = contact({ id: 'a', nom: 'Résidence Les Pins', ville: 'Ville-A', bailleur: 'Bailleur Un' });
  const b = contact({ id: 'b', nom: 'Les Pins', ville: 'Ville-B', bailleur: 'Bailleur Un' });
  const c = contact({ id: 'c', nom: 'Les Pins', ville: 'Ville-A', bailleur: 'Bailleur Deux' });

  it('distingue les homonymes par ville', () => {
    expect(findMatch([a, b], { cat: 'Résidences', nom: 'les pins', ville: 'VILLE B' })?.id).toBe('b');
  });
  it('distingue les homonymes par bailleur', () => {
    expect(findMatch([a, c], { cat: 'Résidences', nom: 'Les Pins', ville: 'Ville-A', bailleur: 'Bailleur Deux' })?.id).toBe('c');
    expect(findMatch([c], { cat: 'Résidences', nom: 'Les Pins', ville: 'Ville-A', bailleur: 'Bailleur Un' })).toBeNull();
  });
  it('bailleur proche (inclusion de mots) accepté', () => {
    expect(findMatch([a], { cat: 'Résidences', nom: 'Les Pins', ville: 'Ville-A', bailleur: 'BAILLEUR UN SA' })?.id).toBe('a');
  });
  it('ville inconnue : seulement si candidat unique', () => {
    expect(findMatch([a], { cat: 'Résidences', nom: 'Les Pins' })?.id).toBe('a');
    expect(findMatch([a, b], { cat: 'Résidences', nom: 'Les Pins' })).toBeNull();
    const noVille = contact({ id: 'n', nom: 'Les Pins', ville: '' });
    expect(findMatch([noVille], { cat: 'Résidences', nom: 'Les Pins', ville: 'Ville-A' })?.id).toBe('n');
  });
  it('catégorie différente : pas de correspondance', () => {
    expect(findMatch([a], { cat: 'Locataires', nom: 'Résidence Les Pins', ville: 'Ville-A' })).toBeNull();
  });
  it('locataires homonymes dans des résidences différentes', () => {
    const t1 = contact({ id: 't1', cat: 'Locataires', nom: 'M. Test', ville: 'Ville-A', residence: 'Les Pins' });
    const t2 = contact({ id: 't2', cat: 'Locataires', nom: 'M. Test', ville: 'Ville-A', residence: 'Les Chênes' });
    expect(findMatch([t1, t2], { cat: 'Locataires', nom: 'M TEST', ville: 'Ville-A', residence: 'Résidence Les Chênes' })?.id).toBe('t2');
  });
});

describe('mergeContact', () => {
  it('ne remplace jamais un champ renseigné par du vide, complète les vides', () => {
    const existing = contact({ id: 'r', sub: 'Saisi à la main', adresse: '' });
    const { contact: out, changed } = mergeContact(
      existing,
      'ignored',
      { cat: 'Résidences', nom: 'Autre nom', sub: '', adresse: '1 rue A, 00000 Testville', bailleur: 'B' },
      99,
    );
    expect(changed).toBe(true);
    expect(out.id).toBe('r');
    expect(out.nom).toBe('Les Tilleuls');
    expect(out.sub).toBe('Saisi à la main');
    expect(out.adresse).toBe('1 rue A, 00000 Testville');
    expect(out.bailleur).toBe('B');
    expect(out.updatedAt).toBe(99);
    expect(out.searchText).toContain('1 rue a');
  });
  it('est idempotent', () => {
    const patch = {
      cat: 'Locataires' as const,
      nom: 'M. Test',
      sub: 'Bât B',
      tels: [{ label: 'Appeler', numero: '06 00 00 00 01' }],
      docs: [{ type: 'BT' as const, numero: 'BT 1', storagePath: 'sources/1/a.pdf' }],
    };
    const first = mergeContact(null, 'id1', patch, 10);
    expect(first.changed).toBe(true);
    expect(first.contact.createdAt).toBe(10);
    const second = mergeContact(first.contact, 'id1', patch, 20);
    expect(second.changed).toBe(false);
    expect(second.contact.updatedAt).toBe(10);
    expect(second.contact.docs).toHaveLength(1);
    expect(second.contact.tels).toHaveLength(1);
  });
  it('ne produit pas de undefined', () => {
    const { contact: out } = mergeContact(null, 'id', { cat: 'Résidences', nom: 'X', bailleur: undefined }, 1);
    expect(Object.values(out).includes(undefined)).toBe(false);
  });
});
