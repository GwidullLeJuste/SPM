import { depuis, evaluerSauvegardes, plusRecent, type EtatBrut } from './etat';

const H = 3600_000;
const MAINTENANT = Date.UTC(2027, 0, 15, 9, 0);

const toutBon: EtatBrut = {
  derniereSauvegardeBase: MAINTENANT - 7 * H,
  pitr: true,
  corbeilleJours: 30,
  dernierExportSecours: MAINTENANT - 7 * H,
  copieFichiersSecours: { fin: MAINTENANT - 6 * H, statut: 'SUCCESS' },
  copieBureau: { fin: MAINTENANT - 6 * H, etat: 'ok', destinations: [{ etat: 'ok' }, { etat: 'ok' }] },
  essai: { date: MAINTENANT - 10 * 24 * H, resultat: 'ok' },
};

const ligne = (brut: EtatBrut, cle: string) =>
  evaluerSauvegardes(brut, MAINTENANT).lignes.find((l) => l.cle === cle)!;

describe('evaluerSauvegardes', () => {
  it('tout à jour : vert partout', () => {
    const etat = evaluerSauvegardes(toutBon, MAINTENANT);
    expect(etat.global).toBe('vert');
    expect(etat.lignes).toHaveLength(7);
    expect(etat.lignes.every((l) => l.couleur === 'vert')).toBe(true);
  });

  it('copie de nuit en retard : orange après 36 h, rouge après 72 h', () => {
    expect(ligne({ ...toutBon, derniereSauvegardeBase: MAINTENANT - 40 * H }, 'base_nuit').couleur).toBe('orange');
    expect(ligne({ ...toutBon, derniereSauvegardeBase: MAINTENANT - 80 * H }, 'base_nuit').couleur).toBe('rouge');
    expect(ligne({ ...toutBon, derniereSauvegardeBase: null }, 'base_nuit').couleur).toBe('rouge');
  });

  it('lecture impossible : gris, mais le global reste au pire des autres', () => {
    const etat = evaluerSauvegardes({ ...toutBon, pitr: undefined }, MAINTENANT);
    expect(etat.lignes.find((l) => l.cle === 'base_minute')!.couleur).toBe('gris');
    expect(etat.global).toBe('gris');
    expect(evaluerSauvegardes({ ...toutBon, pitr: undefined, essai: null }, MAINTENANT).global).toBe('orange');
  });

  it('copie de secours des fichiers en échec : rouge', () => {
    const l = ligne({ ...toutBon, copieFichiersSecours: { fin: MAINTENANT - H, statut: 'FAILED' } }, 'secours_fichiers');
    expect(l.couleur).toBe('rouge');
  });

  it('bureau : disque externe absent = orange avec la raison, échec = rouge, pas en place = orange', () => {
    const partiel = ligne(
      { ...toutBon, copieBureau: { fin: MAINTENANT - H, etat: 'partiel', destinations: [{ etat: 'ok' }, { etat: 'absente' }] } },
      'bureau',
    );
    expect(partiel.couleur).toBe('orange');
    expect(partiel.detail).toContain('disque externe non branché');
    expect(ligne({ ...toutBon, copieBureau: { fin: MAINTENANT - H, etat: 'echec', destinations: [] } }, 'bureau').couleur).toBe('rouge');
    expect(ligne({ ...toutBon, copieBureau: null }, 'bureau').detail).toBe('Pas encore en place');
  });

  it('essai de restauration : vert 35 jours, orange jusqu à 60, rouge si échec', () => {
    expect(ligne({ ...toutBon, essai: { date: MAINTENANT - 40 * 24 * H, resultat: 'ok' } }, 'essai').couleur).toBe('orange');
    expect(ligne({ ...toutBon, essai: { date: MAINTENANT - 61 * 24 * H, resultat: 'ok' } }, 'essai').couleur).toBe('rouge');
    expect(ligne({ ...toutBon, essai: { date: MAINTENANT - H, resultat: 'echec' } }, 'essai').couleur).toBe('rouge');
  });

  it('corbeille trop courte : orange', () => {
    expect(ligne({ ...toutBon, corbeilleJours: 7 }, 'fichiers_corbeille').couleur).toBe('orange');
  });
});

describe('outils', () => {
  it('depuis', () => {
    expect(depuis(MAINTENANT - 10 * 60_000, MAINTENANT)).toBe("Il y a moins d'une heure");
    expect(depuis(MAINTENANT - 5 * H, MAINTENANT)).toBe('Il y a 5 h');
    expect(depuis(MAINTENANT - 72 * H, MAINTENANT)).toBe('Il y a 3 jours');
  });

  it('plusRecent', () => {
    expect(plusRecent(['a/20270101T020000Z.json', 'a/20270114T020000Z.json', 'a/x.txt'])).toBe('a/20270114T020000Z.json');
    expect(plusRecent([])).toBeNull();
  });
});
