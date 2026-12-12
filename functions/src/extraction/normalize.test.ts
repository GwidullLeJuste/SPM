/// <reference types="jest" />
import {
  addDaysIso,
  clean,
  normalizeBailleur,
  normalizeCity,
  normalizeIsoDate,
  normalizePhone,
  normalizePostalCode,
  parseDelai,
  toExtractedFields,
} from './normalize';
import type { RawExtraction } from './schema';

describe('clean', () => {
  it('trims and collapses whitespace', () => {
    expect(clean('  12   rue\n des  Lilas ')).toBe('12 rue des Lilas');
    expect(clean('   ')).toBeUndefined();
    expect(clean(null)).toBeUndefined();
  });
});

describe('normalizePhone', () => {
  it.each([
    ['0612345678', '06 12 34 56 78'],
    ['06.12.34.56.78', '06 12 34 56 78'],
    ['06-12-34-56-78', '06 12 34 56 78'],
    ['+33 6 12 34 56 78', '06 12 34 56 78'],
    ['+33 (0)6 12 34 56 78', '06 12 34 56 78'],
    ['0033612345678', '06 12 34 56 78'],
    ['612345678', '06 12 34 56 78'],
    ['04 93 00 00 00', '04 93 00 00 00'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });
  it('keeps unknown formats as-is and drops empty', () => {
    expect(normalizePhone('+377 93 12 34 56')).toBe('+377 93 12 34 56');
    expect(normalizePhone('néant')).toBeUndefined();
    expect(normalizePhone(null)).toBeUndefined();
  });
});

describe('normalizeCity', () => {
  it.each([
    ['NICE', 'Nice'],
    ['CANNES LA BOCCA', 'Cannes'],
    ['LE CANNET', 'Le Cannet'],
    ['ST LAURENT DU VAR', 'Saint-Laurent-du-Var'],
    ['saint-laurent-du-var', 'Saint-Laurent-du-Var'],
    ['CAGNES SUR MER', 'Cagnes-sur-Mer'],
    ['LA TRINITE', 'La Trinité'],
    ['NICE CEDEX 3', 'Nice'],
    ['06200 NICE', 'Nice'],
    ['MANDELIEU LA NAPOULE', 'Mandelieu-la-Napoule'],
    ["CAP D'AIL", "Cap-d'Ail"],
    ['JUAN LES PINS', 'Antibes'],
    ['VILLENEUVE SUR LOT', 'Villeneuve-sur-Lot'],
    ['LA COLLE SUR LOUP', 'La Colle-sur-Loup'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeCity(input)).toBe(expected);
  });
  it('returns undefined for empty', () => {
    expect(normalizeCity('  ')).toBeUndefined();
    expect(normalizeCity(null)).toBeUndefined();
  });
});

describe('normalizeBailleur', () => {
  it.each([
    ['ERILIA - Agence de Cannes', 'Erilia'],
    ['CDC HABITAT SOCIAL', 'CDC Habitat'],
    ['BATIGERE SAREL', 'Batigère'],
    ["COTE D'AZUR HABITAT", "Côte d'Azur Habitat"],
    ['Métropole Nice Côte d’Azur', "Métropole Nice Côte d'Azur"],
    ['Ville de Nice', 'Ville de Nice'],
    ['Autre Bailleur SA', 'Autre Bailleur SA'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeBailleur(input)).toBe(expected);
  });
});

describe('dates', () => {
  it('normalizeIsoDate', () => {
    expect(normalizeIsoDate('2026-03-04')).toBe('2026-03-04');
    expect(normalizeIsoDate('04/03/2026')).toBe('2026-03-04');
    expect(normalizeIsoDate('2026-02-30')).toBeUndefined();
    expect(normalizeIsoDate('mars 2026')).toBeUndefined();
  });
  it('addDaysIso crosses months and years', () => {
    expect(addDaysIso('2026-12-30', 2)).toBe('2027-01-01');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('normalizePostalCode', () => {
    expect(normalizePostalCode('06 400')).toBe('06400');
    expect(normalizePostalCode('6400')).toBeUndefined();
  });
});

describe('parseDelai', () => {
  it.each([
    ['48h', 2],
    ['72 heures', 3],
    ['24H', 1],
    ['8 jours', 8],
    ['1 semaine', 7],
    ['2 semaines', 14],
    ['une semaine', 7],
    ['1 mois', 30],
    ['URGENT', 1],
    ['Urgence', 1],
    ['P2 - 15 jours', 15],
  ])('%s -> %d', (input, expected) => {
    expect(parseDelai(input)).toBe(expected);
  });
  it('unknown -> undefined', () => {
    expect(parseDelai('normal')).toBeUndefined();
    expect(parseDelai(null)).toBeUndefined();
  });
});

function raw(overrides: Partial<RawExtraction> = {}): RawExtraction {
  return {
    numeroBon: null,
    bailleur: null,
    residence: null,
    adresse: { rue: null, codePostal: null, ville: null },
    lieuType: null,
    locataire: null,
    objet: null,
    dateEmission: null,
    delaiJours: null,
    delaiTexte: null,
    dateEcheance: null,
    confidence: 0.5,
    warnings: [],
    ...overrides,
  };
}

describe('toExtractedFields', () => {
  it('maps a full occupied work order', () => {
    const out = toExtractedFields(
      raw({
        numeroBon: ' BT-2026-00123 ',
        bailleur: 'ERILIA',
        residence: 'Les  Pins',
        adresse: { rue: '12 av. des Fleurs, Bât B, Logt 34', codePostal: '06150', ville: 'CANNES LA BOCCA' },
        lieuType: 'logement_occupe',
        locataire: { nom: 'M. DUPONT Jean', telephone: '06.12.34.56.78' },
        objet: 'Remplacement moteur volet roulant chambre.',
        dateEmission: '2026-12-01',
        delaiJours: 7,
        delaiTexte: '1 semaine',
        confidence: 0.92,
      }),
    );
    expect(out).toEqual({
      numeroBon: 'BT-2026-00123',
      bailleur: 'Erilia',
      residence: 'Les Pins',
      adresse: { rue: '12 av. des Fleurs, Bât B, Logt 34', codePostal: '06150', ville: 'Cannes' },
      lieuType: 'logement_occupe',
      locataire: { nom: 'M. DUPONT Jean', telephone: '06 12 34 56 78' },
      objet: 'Remplacement moteur volet roulant chambre.',
      dateEmission: '2026-12-01',
      delaiJours: 7,
      dateEcheance: '2026-12-08',
      confidence: 0.92,
    });
  });

  it('omits absent fields and never invents values', () => {
    const out = toExtractedFields(raw({ confidence: 0.1 }));
    expect(out).toEqual({ confidence: 0.1 });
  });

  it('forces locataire null for vacant / common areas', () => {
    expect(
      toExtractedFields(raw({ lieuType: 'logement_vide', locataire: { nom: 'X', telephone: null } })).locataire,
    ).toBeNull();
    expect(toExtractedFields(raw({ lieuType: 'parties_communes' })).locataire).toBeNull();
  });

  it('infers logement_occupe when a tenant is given', () => {
    const out = toExtractedFields(raw({ locataire: { nom: 'Mme Martin', telephone: null } }));
    expect(out.lieuType).toBe('logement_occupe');
    expect(out.locataire).toEqual({ nom: 'Mme Martin' });
  });

  it('keeps explicit dateEcheance over computed one', () => {
    const out = toExtractedFields(
      raw({ dateEmission: '2026-12-01', delaiJours: 2, dateEcheance: '2026-12-10' }),
    );
    expect(out.dateEcheance).toBe('2026-12-10');
    expect(out.delaiJours).toBe(2);
  });

  it('falls back to delaiTexte when delaiJours is missing', () => {
    const out = toExtractedFields(raw({ dateEmission: '2026-12-01', delaiTexte: 'Urgence 48H' }));
    expect(out.delaiJours).toBe(2);
    expect(out.dateEcheance).toBe('2026-12-03');
  });

  it('clamps confidence and warns on bad values', () => {
    const out = toExtractedFields(
      raw({ confidence: 1.7, dateEmission: '31/02/2026', adresse: { rue: null, codePostal: 'ABC', ville: null } }),
    );
    expect(out.confidence).toBe(1);
    expect(out.dateEmission).toBeUndefined();
    expect(out.adresse).toBeUndefined();
    expect(out.warnings).toHaveLength(2);
  });
});
