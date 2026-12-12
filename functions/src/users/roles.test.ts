import { describe, expect, it } from '@jest/globals';
import { pickUserColor, roleLabel, USER_COLOR_PALETTE } from './roles';

describe('pickUserColor', () => {
  it('prend la première couleur si aucune utilisée', () => {
    expect(pickUserColor([])).toBe(USER_COLOR_PALETTE[0]);
  });
  it('évite les couleurs déjà prises (insensible à la casse)', () => {
    expect(pickUserColor([USER_COLOR_PALETTE[0].toLowerCase(), undefined, null])).toBe(USER_COLOR_PALETTE[1]);
  });
  it('choisit la moins utilisée quand la palette est épuisée', () => {
    const used = [...USER_COLOR_PALETTE, ...USER_COLOR_PALETTE.filter((_, i) => i !== 3)];
    expect(pickUserColor(used)).toBe(USER_COLOR_PALETTE[3]);
  });
  it('ignore les couleurs hors palette', () => {
    expect(pickUserColor(['#000000'])).toBe(USER_COLOR_PALETTE[0]);
  });
  it('palette sans doublon', () => {
    expect(new Set(USER_COLOR_PALETTE).size).toBe(USER_COLOR_PALETTE.length);
  });
});

describe('roleLabel', () => {
  it('libellés français', () => {
    expect(roleLabel('admin')).toBe('administrateur');
    expect(roleLabel('secretaire')).toBe('secrétaire');
    expect(roleLabel('ouvrier')).toBe('ouvrier');
  });
});
