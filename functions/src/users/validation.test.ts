import { parseInvite, parseResend, parseUpdate, selfUpdateViolation } from './validation';

describe('parseInvite', () => {
  it('normalise e-mail et nom', () => {
    const r = parseInvite({ email: '  Jean@Exemple.FR ', displayName: ' Jean Dupont ', role: 'ouvrier' });
    expect(r).toEqual({ ok: true, data: { email: 'jean@exemple.fr', displayName: 'Jean Dupont', role: 'ouvrier' } });
  });
  it('refuse un e-mail invalide', () => {
    expect(parseInvite({ email: 'pas-un-mail', displayName: 'Jean', role: 'ouvrier' })).toEqual({
      ok: false,
      message: 'Adresse e-mail invalide.',
    });
  });
  it('refuse un rôle inconnu', () => {
    const r = parseInvite({ email: 'a@b.fr', displayName: 'Jean', role: 'chef' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Rôle invalide/);
  });
  it('refuse une entrée vide', () => {
    expect(parseInvite(undefined).ok).toBe(false);
    expect(parseInvite(null).ok).toBe(false);
  });
  it('accepte un téléphone', () => {
    const r = parseInvite({ email: 'a@b.fr', displayName: 'Jean', role: 'secretaire', phone: '+33 6 12 34 56 78' });
    expect(r.ok && r.data.phone).toBe('+33 6 12 34 56 78');
  });
  it('refuse un téléphone invalide', () => {
    expect(parseInvite({ email: 'a@b.fr', displayName: 'Jean', role: 'ouvrier', phone: '<b>' }).ok).toBe(false);
  });
});

describe('parseUpdate', () => {
  it('exige au moins une modification', () => {
    expect(parseUpdate({ uid: 'u1' })).toEqual({ ok: false, message: 'Aucune modification demandée.' });
  });
  it('accepte role / active / couleur', () => {
    expect(parseUpdate({ uid: 'u1', role: 'admin', active: false, color: '#aabbcc' }).ok).toBe(true);
  });
  it('accepte un téléphone vide (suppression)', () => {
    expect(parseUpdate({ uid: 'u1', phone: '' }).ok).toBe(true);
  });
  it('refuse une couleur invalide', () => {
    expect(parseUpdate({ uid: 'u1', color: 'red' }).ok).toBe(false);
  });

  it('accepte « technicien » seul (patron affiché comme technicien)', () => {
    expect(parseUpdate({ uid: 'u1', technicien: true }).ok).toBe(true);
    expect(parseUpdate({ uid: 'u1', montreComplete: true }).ok).toBe(true);
    expect(parseUpdate({ uid: 'u1', montreComplete: 'oui' }).ok).toBe(false);
    expect(parseUpdate({ uid: 'u1', technicien: 'oui' }).ok).toBe(false);
  });
  it('exige un uid', () => {
    expect(parseUpdate({ role: 'admin' }).ok).toBe(false);
  });
});

describe('parseResend', () => {
  it('valide uid', () => {
    expect(parseResend({ uid: 'abc' })).toEqual({ ok: true, data: { uid: 'abc' } });
    expect(parseResend({ uid: '' }).ok).toBe(false);
  });
});

describe('selfUpdateViolation', () => {
  it('autorise la modification des autres', () => {
    expect(selfUpdateViolation('me', { uid: 'other', role: 'ouvrier', active: false })).toBeNull();
  });
  it('interdit de se rétrograder', () => {
    expect(selfUpdateViolation('me', { uid: 'me', role: 'secretaire' })).toMatch(/propre rôle administrateur/);
  });
  it('interdit de se désactiver', () => {
    expect(selfUpdateViolation('me', { uid: 'me', active: false })).toMatch(/désactiver votre propre compte/);
  });
  it('autorise de modifier son nom / sa couleur', () => {
    expect(selfUpdateViolation('me', { uid: 'me', displayName: 'X', color: '#000000', role: 'admin', active: true })).toBeNull();
  });
});
