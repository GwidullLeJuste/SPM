/**
 * MODE DÉMO — remplace services/auth.ts. Aucun mot de passe vérifié :
 * l'e-mail choisit le rôle (« secretaire » -> secrétaire, « ouvrier » -> ouvrier, sinon admin).
 */
import type { User as FirebaseUser } from "firebase/auth";

import type { AppUser, Role } from "@/types/models";

import { fakeFirebaseUser } from "./firebase";
import { DEMO_UIDS } from "./seed";
import { delay, getState, mutate, watch } from "./store";

export const ROLES: readonly Role[] = ["admin", "ouvrier", "secretaire"];

export function isRole(value: unknown): value is Role {
  return (
    typeof value === "string" && (ROLES as readonly string[]).includes(value)
  );
}

export const ACCOUNT_DISABLED_MESSAGE =
  "Compte désactivé, contactez l'administrateur.";
export const NO_PROFILE_MESSAGE =
  "Votre compte n'est pas encore configuré. Contactez l'administrateur.";

export class AuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  return "Une erreur est survenue. Réessayez.";
}

function norm(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Utilisateur démo correspondant à l'e-mail saisi. */
function uidForEmail(email: string): string {
  const e = norm(email.trim());
  const exact = Object.values(getState().users).find(
    (u) => norm(u.email) === e,
  );
  if (exact) return exact.uid;
  if (e.includes("secretaire") || e.includes("samantha"))
    return DEMO_UIDS.secretaire;
  if (e.includes("justine")) return DEMO_UIDS.secretaire2;
  if (e.includes("ludwig")) return DEMO_UIDS.ouvrier1;
  if (e.includes("ouvrier") || e.includes("technicien") || e.includes("romain"))
    return DEMO_UIDS.ouvrier2;
  return DEMO_UIDS.admin;
}

function uidForRole(role: Role): string {
  return role === "admin"
    ? DEMO_UIDS.admin
    : role === "secretaire"
      ? DEMO_UIDS.secretaire2
      : DEMO_UIDS.ouvrier2;
}

export async function signIn(
  email: string,
  _password: string,
): Promise<FirebaseUser> {
  if (!email.trim())
    throw new AuthError(
      "auth/missing-email",
      "Saisissez votre adresse e-mail.",
    );
  await delay(300);
  const uid = uidForEmail(email);
  await mutate((s) => {
    s.sessionUid = uid;
    // un compte démo désactivé est réactivé pour ne pas bloquer l'essai
    if (s.users[uid]) s.users[uid].active = true;
  });
  return fakeFirebaseUser(uid);
}

/** Démo : change de rôle sans se déconnecter (bouton « Changer de rôle (démo) »). */
export async function demoSwitchRole(role: Role): Promise<void> {
  const uid = uidForRole(role);
  await mutate((s) => {
    s.sessionUid = uid;
    if (s.users[uid]) s.users[uid].active = true;
  });
}

/** MODE DÉMO : pas de vrai mot de passe ; on demande seulement qu'il soit saisi. */
export async function confirmerMotDePasse(password: string): Promise<void> {
  if (!password)
    throw new AuthError(
      "auth/missing-password",
      "Saisissez votre mot de passe.",
    );
}

export async function signOut(): Promise<void> {
  await mutate((s) => {
    s.sessionUid = null;
  });
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!email.trim()) {
    throw new AuthError(
      "auth/missing-email",
      "Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.",
    );
  }
  await delay(300); // démo : aucun e-mail n'est envoyé
}

export interface AuthSession {
  firebaseUser: FirebaseUser;
  role: Role | null;
  user: AppUser | null;
}

export async function loadSession(
  firebaseUser: FirebaseUser,
  _forceRefresh = false,
): Promise<AuthSession> {
  const u = getState().users[firebaseUser.uid];
  if (!u) return { firebaseUser, role: null, user: null };
  const role: Role =
    u.role === "ouvrier" && u.droitsSecretaire ? "secretaire" : u.role;
  return { firebaseUser, role, user: { ...u } };
}

export function subscribeToSession(
  onChange: (session: AuthSession | null) => void,
  _onError: (message: string) => void,
): () => void {
  return watch(
    (s) =>
      s.sessionUid ? (s.users[s.sessionUid] ?? { uid: s.sessionUid }) : null,
    (u) => {
      if (!u) onChange(null);
      else void loadSession(fakeFirebaseUser(u.uid)).then(onChange);
    },
  );
}
