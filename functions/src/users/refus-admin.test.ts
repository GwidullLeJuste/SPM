import { refusAdmin } from './validation';

describe('refusAdmin', () => {
  it('accepte un administrateur actif', () => {
    expect(refusAdmin('admin', { active: true, role: 'admin' })).toBeNull();
  });
  it('accepte le premier compte sans fiche', () => {
    expect(refusAdmin('admin', null)).toBeNull();
  });
  it('refuse un autre rôle', () => {
    expect(refusAdmin('secretaire', { active: true, role: 'secretaire' })).not.toBeNull();
  });
  it('refuse un administrateur désactivé dont le jeton est encore valable', () => {
    expect(refusAdmin('admin', { active: false, role: 'admin' })).toBe('Ce compte est désactivé.');
  });
  it('refuse un rôle retiré dont le jeton dit encore admin', () => {
    expect(refusAdmin('admin', { active: true, role: 'ouvrier' })).not.toBeNull();
  });
});
