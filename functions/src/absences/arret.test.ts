import { arretAEffacer } from './arret';

const j = (path: string) => ({ path, nom: 'arret.pdf', mimeType: 'application/pdf', ajouteLe: 1 });
const avant = { uid: 'u1', motif: 'maladie', au: '2026-12-20', justificatif: j('absences/u1/a1/arret-1.pdf') };

describe('arretAEffacer', () => {
  it('absence supprimée : arrêt effacé', () => {
    expect(arretAEffacer('a1', avant, null)).toBe('absences/u1/a1/arret-1.pdf');
  });
  it('arrêt retiré ou remplacé : ancien fichier effacé', () => {
    expect(arretAEffacer('a1', avant, { ...avant, justificatif: null })).toBe('absences/u1/a1/arret-1.pdf');
    expect(arretAEffacer('a1', avant, { ...avant, justificatif: j('absences/u1/a1/arret-2.pdf') })).toBe(
      'absences/u1/a1/arret-1.pdf',
    );
  });
  it('arrêt inchangé, ou pas d’arrêt : rien', () => {
    expect(arretAEffacer('a1', avant, { ...avant, notes: 'x' })).toBeNull();
    expect(arretAEffacer('a1', { uid: 'u1' }, null)).toBeNull();
    expect(arretAEffacer('a1', undefined, avant)).toBeNull();
  });
  it('jamais un fichier rangé ailleurs', () => {
    for (const path of ['absences/u2/a1/x.pdf', 'absences/u1/a2/x.pdf', 'absences/u1/a1/../../u2/a9/x.pdf', 'reports/r1/x.pdf'])
      expect(arretAEffacer('a1', { ...avant, justificatif: j(path) }, null)).toBeNull();
  });
});
