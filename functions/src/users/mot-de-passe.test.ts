import { ALPHABET_TEMPORAIRE, motDePasseTemporaire, refusMotDePasseTemporaire } from './mot-de-passe';

describe('motDePasseTemporaire', () => {
  it('donne 2 groupes de 4 signes lisibles', () => {
    const m = motDePasseTemporaire();
    expect(m).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    for (const c of m.replace('-', '')) expect(ALPHABET_TEMPORAIRE).toContain(c);
  });
  it('utilise le tirage fourni', () => {
    expect(motDePasseTemporaire(() => 0)).toBe('AAAA-AAAA');
  });
  it('ne contient ni 0, O, 1, I ni L', () => {
    expect(ALPHABET_TEMPORAIRE).not.toMatch(/[0O1IL]/);
  });
});

describe('refusMotDePasseTemporaire', () => {
  it('refuse pour soi-même', () => {
    expect(refusMotDePasseTemporaire('a', 'a', false)).toMatch(/Mon compte/);
  });
  it('refuse un compte désactivé', () => {
    expect(refusMotDePasseTemporaire('a', 'b', true)).toMatch(/désactivé/);
  });
  it('refuse le compte qui lit les plantages (N4)', () => {
    expect(refusMotDePasseTemporaire('a', 'b', false, { voitPlantages: true })).toMatch(/plantages/);
  });
  it('accepte un autre compte actif', () => {
    expect(refusMotDePasseTemporaire('a', 'b', false)).toBeNull();
  });
});
