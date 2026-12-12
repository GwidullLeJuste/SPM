import { describe, expect, it } from '@jest/globals';
import { buildInviteEmail, escapeHtml, firstName } from './email';

const base = {
  displayName: 'Jean Dupont',
  email: 'jean.dupont@example.com',
  role: 'ouvrier' as const,
  link: 'https://spm.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=ABC&continueUrl=x',
};

describe('escapeHtml', () => {
  it('échappe les caractères spéciaux', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('firstName', () => {
  it('prend le premier mot', () => {
    expect(firstName('  Marie-Claire  Martin ')).toBe('Marie-Claire');
    expect(firstName('Paul')).toBe('Paul');
  });
});

describe('buildInviteEmail', () => {
  it('contient le prénom, le rôle lisible, l’e-mail et le lien (texte)', () => {
    const m = buildInviteEmail(base);
    expect(m.subject).toBe("Invitation à l'application SPM Bons");
    expect(m.text).toContain('Bonjour Jean,');
    expect(m.text).toContain("rejoindre l'application SPM Bons en tant que ouvrier");
    expect(m.text).toContain('lien valable 1 heure');
    expect(m.text).toContain(base.link);
    expect(m.text).toContain('jean.dupont@example.com');
  });

  it('affiche un bouton et le lien en clair (HTML), avec & échappé', () => {
    const m = buildInviteEmail({ ...base, role: 'secretaire' });
    const escapedLink = base.link.replace(/&/g, '&amp;');
    expect(m.html).toContain(`href="${escapedLink}"`);
    expect(m.html).toContain(`>${escapedLink}</a>`);
    expect(m.html).toContain('Choisir mon mot de passe');
    expect(m.html).toContain('<strong>secrétaire</strong>');
    expect(m.html).not.toContain('&oobCode');
  });

  it('libellé admin', () => {
    expect(buildInviteEmail({ ...base, role: 'admin' }).text).toContain('en tant que administrateur');
  });

  it('échappe les valeurs saisies par l’utilisateur', () => {
    const m = buildInviteEmail({ ...base, displayName: '<script>alert(1)</script> X' });
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('Bonjour &lt;script&gt;alert(1)&lt;/script&gt;,');
  });

  it('objet différent pour un rappel', () => {
    expect(buildInviteEmail({ ...base, reminder: true }).subject).toMatch(/^Rappel/);
  });
});
