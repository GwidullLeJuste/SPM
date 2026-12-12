import { couleurBon, initiales, techsDuBon } from './technicien';

const users = new Map([
  ['a', { uid: 'a', displayName: 'Ludwig', color: '#E8590C' }],
  ['b', { uid: 'b', displayName: 'Romain Test', color: undefined }],
]);

describe('technicien', () => {
  it('couleur du premier assigné qui en a une', () => {
    expect(couleurBon(['b', 'a'], users)).toBe('#E8590C');
    expect(couleurBon([], users)).toBeNull();
    expect(couleurBon(['x'], users)).toBeNull();
  });
  it('ignore les inconnus', () => {
    expect(techsDuBon(['x', 'a'], users).map((u) => u.uid)).toEqual(['a']);
  });
  it('initiales', () => {
    expect(initiales('Ludwig')).toBe('L');
    expect(initiales('Romain Test')).toBe('RT');
    expect(initiales(' ')).toBe('?');
  });
});
