/**
 * Authentification Firebase (e-mail + mot de passe).
 *
 * - Le rôle vient du custom claim `role` du jeton d'identité (source d'autorité pour les règles
 *   Firestore). Le document users/{uid} fournit le profil (nom, couleur, actif...).
 * - Tous les messages d'erreur renvoyés sont en français (AuthError.message).
 */
import { FirebaseError } from "firebase/app";
import {
  EmailAuthProvider,
  getIdTokenResult,
  reauthenticateWithCredential,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";

import { auth, db, functions } from "@/services/firebase";
import { FUNCTIONS, type AppUser, type Role } from "@/types/models";
import { enLigne } from "@/lib/hors-ligne/reseau";
import { ecrire, lire } from "@/lib/hors-ligne/stockage";

const CLE_SESSION = "session";

auth.languageCode = "fr";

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

/** Erreur d'authentification avec message prêt à afficher (français). */
export class AuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

const MESSAGES: Record<string, string> = {
  "auth/invalid-email": "Adresse e-mail invalide.",
  "auth/missing-email": "Saisissez votre adresse e-mail.",
  "auth/missing-password": "Saisissez votre mot de passe.",
  "auth/wrong-password": "E-mail ou mot de passe incorrect.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/invalid-login-credentials": "E-mail ou mot de passe incorrect.",
  "auth/user-not-found": "E-mail ou mot de passe incorrect.",
  "auth/user-disabled": ACCOUNT_DISABLED_MESSAGE,
  "auth/too-many-requests":
    "Trop de tentatives. Patientez quelques minutes ou réinitialisez votre mot de passe.",
  "auth/network-request-failed":
    "Pas de connexion internet. Vérifiez le réseau et réessayez.",
  "auth/internal-error": "Erreur du serveur. Réessayez dans un instant.",
  "auth/user-token-expired": "Votre session a expiré. Reconnectez-vous.",
  "auth/requires-recent-login": "Votre session a expiré. Reconnectez-vous.",
  "auth/operation-not-allowed":
    "Ce mode de connexion n'est pas activé. Contactez l'administrateur.",
  "permission-denied": "Accès refusé. Contactez l'administrateur.",
  unavailable: "Serveur injoignable. Vérifiez votre connexion internet.",
};

/** Convertit n'importe quelle erreur (Firebase ou autre) en message français. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  const code =
    error instanceof FirebaseError
      ? error.code
      : typeof error === "object" && error && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
  return MESSAGES[code] ?? "Une erreur est survenue. Réessayez.";
}

function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  const code = error instanceof FirebaseError ? error.code : "unknown";
  return new AuthError(code, authErrorMessage(error));
}

export async function signIn(
  email: string,
  password: string,
): Promise<FirebaseUser> {
  const trimmed = email.trim();
  if (!trimmed)
    throw new AuthError("auth/missing-email", MESSAGES["auth/missing-email"]);
  if (!password)
    throw new AuthError(
      "auth/missing-password",
      MESSAGES["auth/missing-password"],
    );
  try {
    const cred = await signInWithEmailAndPassword(auth, trimmed, password);
    // Rafraîchit le jeton pour récupérer un rôle éventuellement modifié par l'admin.
    await getIdTokenResult(cred.user, true);
    return cred.user;
  } catch (error) {
    throw toAuthError(error);
  }
}

/**
 * Opération sensible (RIB, cachet) : la personne retape son mot de passe.
 * Le serveur n'accepte ensuite le changement que dans les 5 minutes.
 */
export async function confirmerMotDePasse(password: string): Promise<void> {
  const u = auth.currentUser;
  if (!u?.email)
    throw new AuthError(
      "auth/no-current-user",
      "Session expirée : reconnectez-vous.",
    );
  if (!password)
    throw new AuthError(
      "auth/missing-password",
      MESSAGES["auth/missing-password"],
    );
  try {
    await reauthenticateWithCredential(
      u,
      EmailAuthProvider.credential(u.email, password),
    );
    await getIdTokenResult(u, true);
  } catch (error) {
    throw toAuthError(error);
  }
}

export async function signOut(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch (error) {
    throw toAuthError(error);
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const trimmed = email.trim();
  if (!trimmed) {
    throw new AuthError(
      "auth/missing-email",
      "Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.",
    );
  }
  try {
    await sendPasswordResetEmail(auth, trimmed);
  } catch (error) {
    // Ne pas révéler si le compte existe.
    if (error instanceof FirebaseError && error.code === "auth/user-not-found")
      return;
    throw toAuthError(error);
  }
}

export interface AuthSession {
  firebaseUser: FirebaseUser;
  role: Role | null;
  user: AppUser | null;
}

/**
 * Charge le rôle (custom claim) et le profil Firestore users/{uid}.
 * Hors ligne, si le document est illisible mais que le claim existe, un profil minimal est
 * reconstruit à partir du compte Firebase pour ne pas bloquer l'ouvrier sur chantier.
 */
export async function loadSession(
  firebaseUser: FirebaseUser,
  forceRefresh = false,
): Promise<AuthSession> {
  const token = await getIdTokenResult(firebaseUser, forceRefresh);
  const claimRole = isRole(token.claims.role) ? token.claims.role : null;

  let data: Partial<AppUser> | null = null;
  try {
    const snap = await getDoc(doc(db, "users", firebaseUser.uid));
    data = snap.exists() ? (snap.data() as Partial<AppUser>) : null;
  } catch (error) {
    if (!claimRole) throw error;
  }

  if (!data && !claimRole) return { firebaseUser, role: null, user: null };

  const baseRole: Role =
    claimRole ?? (isRole(data?.role) ? data.role : "ouvrier");
  const droitsSecretaire =
    token.claims.droitsSecretaire === true || data?.droitsSecretaire === true;
  // Un technicien avec les droits de secrétaire travaille comme une secrétaire dans l'appli
  const role: Role =
    baseRole === "ouvrier" && droitsSecretaire ? "secretaire" : baseRole;
  const user: AppUser = {
    uid: firebaseUser.uid,
    email: data?.email ?? firebaseUser.email ?? "",
    displayName:
      data?.displayName ||
      firebaseUser.displayName ||
      firebaseUser.email ||
      "Utilisateur",
    role: baseRole,
    ...(droitsSecretaire ? { droitsSecretaire: true } : {}),
    ...(data?.technicien === true ? { technicien: true } : {}),
    ...(data?.afficheSecretaire === true ? { afficheSecretaire: true } : {}),
    ...(data?.photo ? { photo: data.photo } : {}),
    ...(data?.mdpTemporaire === true || token.claims.mdpTemporaire === true
      ? { mdpTemporaire: true }
      : {}),
    phone: data?.phone,
    color: data?.color,
    active: data?.active !== false,
    createdAt: data?.createdAt ?? Date.now(),
    invitedBy: data?.invitedBy,
  };
  // Nouvelle adresse confirmée par le lien : le serveur la recopie dans la fiche
  if (
    data?.email &&
    firebaseUser.email &&
    data.email.toLowerCase() !== firebaseUser.email.toLowerCase()
  ) {
    user.email = firebaseUser.email.toLowerCase();
    void httpsCallable(functions, FUNCTIONS.majMonEmail)({}).catch(() => undefined);
  }
  return { firebaseUser, role, user };
}

/**
 * Écoute les changements de session (connexion, déconnexion, rafraîchissement du jeton).
 * `onChange(null)` = déconnecté. `onError` reçoit un message français.
 */
export function subscribeToSession(
  onChange: (session: AuthSession | null) => void,
  onError: (message: string) => void,
): () => void {
  let seq = 0;
  return onIdTokenChanged(auth, async (firebaseUser) => {
    const current = ++seq;
    if (!firebaseUser) {
      onChange(null);
      return;
    }
    try {
      const session = await loadSession(firebaseUser);
      if (current === seq) onChange(session);
      // gardée sur le téléphone pour ouvrir l'application sans réseau
      if (session.user && session.role)
        void ecrire(CLE_SESSION, {
          uid: firebaseUser.uid,
          role: session.role,
          user: session.user,
        });
    } catch (error) {
      // Sans réseau : dernière session de ce compte gardée sur le téléphone
      const code = (error as { code?: string })?.code ?? "";
      const reseau =
        code === "auth/network-request-failed" ||
        code === "unavailable" ||
        !enLigne();
      const garde = reseau
        ? await lire<{ uid: string; role: Role; user: AppUser }>(CLE_SESSION)
        : undefined;
      if (current !== seq) return;
      if (garde && garde.uid === firebaseUser.uid)
        onChange({ firebaseUser, role: garde.role, user: garde.user });
      else onError(authErrorMessage(error));
    }
  });
}
