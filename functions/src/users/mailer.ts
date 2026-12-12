import nodemailer from 'nodemailer';
import type { EmailContent } from './email';
import { MAIL_FROM, SMTP_HOST, SMTP_PASSWORD, SMTP_PORT, SMTP_USER } from './config';

export interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  password: string;
}

/** Options de transport nodemailer (pure, testée). */
export function smtpTransportOptions(s: SmtpSettings) {
  return {
    host: s.host,
    port: s.port,
    // 465 : TLS direct ; autres ports (587) : STARTTLS imposé
    secure: s.port === 465,
    requireTLS: s.port !== 465,
    auth: { user: s.user, pass: s.password },
  };
}

/**
 * Envoie un e-mail via SMTP. Avec Gmail, MAIL_FROM doit correspondre au compte
 * SMTP_USER (ou à un alias « Envoyer en tant que » configuré), sinon Gmail
 * réécrit l'expéditeur.
 */
export async function sendMail(to: string, content: EmailContent): Promise<void> {
  const user = SMTP_USER.value();
  const password = SMTP_PASSWORD.value();
  if (!user || !password) {
    throw new Error('SMTP_USER / SMTP_PASSWORD non configurés');
  }
  const transporter = nodemailer.createTransport(
    smtpTransportOptions({ host: SMTP_HOST.value(), port: SMTP_PORT.value(), user, password }),
  );
  await transporter.sendMail({
    from: MAIL_FROM.value(),
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}
