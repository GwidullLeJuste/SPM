import type { Role } from '../shared/models';
import { roleLabel } from './roles';

export interface InviteEmailInput {
  displayName: string;
  email: string;
  role: Role;
  /** Lien Firebase de choix du mot de passe (generatePasswordResetLink) */
  link: string;
  /** true pour un renvoi d'invitation */
  reminder?: boolean;
}

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Prénom = premier mot du nom affiché (ou nom complet si un seul mot). */
export function firstName(displayName: string): string {
  const trimmed = displayName.trim();
  return trimmed.split(/\s+/)[0] || trimmed;
}

/** Construit l'e-mail d'invitation (fonction pure, sans effet de bord). */
export function buildInviteEmail(input: InviteEmailInput): EmailContent {
  const prenom = firstName(input.displayName);
  const role = roleLabel(input.role);
  const subject = input.reminder
    ? "Rappel : votre invitation à l'application SPM Bons"
    : "Invitation à l'application SPM Bons";

  const text = [
    `Bonjour ${prenom},`,
    '',
    `Vous avez été invité(e) à rejoindre l'application SPM Bons en tant que ${role}.`,
    '',
    'Cliquez sur le lien ci-dessous pour choisir votre mot de passe (lien valable 1 heure) :',
    input.link,
    '',
    `Ensuite, installez l'application et connectez-vous avec votre adresse e-mail ${input.email} et le mot de passe choisi.`,
    '',
    "Si le lien a expiré, demandez à un administrateur de vous renvoyer l'invitation.",
    '',
    "L'équipe SPM",
  ].join('\n');

  const h = {
    prenom: escapeHtml(prenom),
    role: escapeHtml(role),
    email: escapeHtml(input.email),
    link: escapeHtml(input.link),
  };

  const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#222;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;padding:32px;">
        <tr><td>
          <h1 style="font-size:20px;margin:0 0 16px;">SPM Bons</h1>
          <p style="font-size:15px;line-height:1.5;">Bonjour ${h.prenom},</p>
          <p style="font-size:15px;line-height:1.5;">Vous avez été invité(e) à rejoindre l'application <strong>SPM Bons</strong> en tant que <strong>${h.role}</strong>.</p>
          <p style="font-size:15px;line-height:1.5;">Cliquez sur le bouton ci-dessous pour choisir votre mot de passe (lien valable 1 heure) :</p>
          <p style="text-align:center;margin:28px 0;">
            <a href="${h.link}" style="background:#1E88E5;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:6px;font-size:16px;font-weight:bold;display:inline-block;">Choisir mon mot de passe</a>
          </p>
          <p style="font-size:13px;line-height:1.5;color:#555;">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><a href="${h.link}" style="color:#1E88E5;word-break:break-all;">${h.link}</a></p>
          <p style="font-size:15px;line-height:1.5;">Ensuite, installez l'application et connectez-vous avec votre adresse e-mail <strong>${h.email}</strong> et le mot de passe choisi.</p>
          <p style="font-size:13px;line-height:1.5;color:#555;">Si le lien a expiré, demandez à un administrateur de vous renvoyer l'invitation.</p>
          <p style="font-size:15px;line-height:1.5;">L'équipe SPM</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
