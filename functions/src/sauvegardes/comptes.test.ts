import { compteAImporter, fichierComptes, nomFichierComptes } from './comptes';

const u = {
  uid: 'u1',
  email: 'a@b.fr',
  emailVerified: true,
  displayName: 'Jean',
  phoneNumber: undefined,
  disabled: false,
  customClaims: { role: 'ouvrier', droitsSecretaire: true },
  passwordHash: 'SEFTSA==',
  passwordSalt: 'U0FMVA==',
  providerData: [{ providerId: 'password', uid: 'a@b.fr', email: 'a@b.fr' }],
  metadata: { creationTime: 'Tue, 01 Dec 2026 10:00:00 GMT', lastSignInTime: 'Wed, 16 Dec 2026 08:00:00 GMT' },
} as unknown as Parameters<typeof compteAImporter>[0];

describe('export des comptes (firebase auth:import)', () => {
  it('format attendu par auth:import', () => {
    expect(compteAImporter(u)).toEqual({
      localId: 'u1',
      email: 'a@b.fr',
      emailVerified: true,
      displayName: 'Jean',
      customAttributes: '{"role":"ouvrier","droitsSecretaire":true}',
      passwordHash: 'SEFTSA==',
      salt: 'U0FMVA==',
      createdAt: String(Date.parse('2026-12-01T10:00:00Z')),
      lastSignedInAt: String(Date.parse('2026-12-16T08:00:00Z')),
    });
  });
  it('compte désactivé, sans empreinte lisible : signalé', () => {
    const sans = { ...u, uid: 'u2', disabled: true, passwordHash: undefined, passwordSalt: undefined };
    const f = fichierComptes([u, sans]);
    expect(f).toMatchObject({ total: 2, sansEmpreinte: 1 });
    const users = JSON.parse(f.json).users;
    expect(users[1]).toMatchObject({ localId: 'u2', disabled: true });
    expect(users[1].passwordHash).toBeUndefined();
  });
  it('nom horodaté', () => {
    expect(nomFichierComptes(new Date('2026-12-17T00:50:03.123Z'))).toBe('comptes/20261217T005003Z.json');
  });
});
