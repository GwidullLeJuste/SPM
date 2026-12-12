import { defineInt, defineSecret, defineString } from 'firebase-functions/params';

/** Identifiant SMTP (ex. adresse Gmail) — secret. */
export const SMTP_USER = defineSecret('SMTP_USER');
/** Mot de passe SMTP (ex. mot de passe d'application Gmail) — secret. */
export const SMTP_PASSWORD = defineSecret('SMTP_PASSWORD');

export const SMTP_HOST = defineString('SMTP_HOST', { default: 'smtp.gmail.com' });
/** 465 = SSL/TLS direct ; 587 = STARTTLS */
export const SMTP_PORT = defineInt('SMTP_PORT', { default: 465 });
export const MAIL_FROM = defineString('MAIL_FROM', { default: 'SPM <no-reply@spm.fr>' });

/** URL vers laquelle l'utilisateur est renvoyé après avoir choisi son mot de passe. */
export const APP_LOGIN_URL = defineString('APP_LOGIN_URL', { default: 'https://spm-bons.web.app' });
