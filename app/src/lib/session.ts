/**
 * Session : messages d'erreur de connexion en français et réaction à un accès refusé
 * (compte désactivé ou droits changés pendant que l'appli est ouverte).
 * Logique pure, sans Firebase (testée dans session.test.ts).
 */

export const MESSAGE_COMPTE_DESACTIVE =
  "Compte désactivé, contactez l'administrateur.";
export const MESSAGE_FIN_SESSION =
  "Vous avez été déconnecté : votre compte a été modifié par l'administrateur ou votre session a expiré. Reconnectez-vous.";
export const MESSAGE_ERREUR = "Une erreur est survenue. Réessayez.";

const MESSAGES: Record<string, string> = {
  "auth/invalid-email": "Adresse e-mail invalide.",
  "auth/missing-email": "Saisissez votre adresse e-mail.",
  "auth/missing-password": "Saisissez votre mot de passe.",
  "auth/wrong-password": "E-mail ou mot de passe incorrect.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/invalid-login-credentials": "E-mail ou mot de passe incorrect.",
  "auth/user-not-found": "E-mail ou mot de passe incorrect.",
  "auth/user-disabled": MESSAGE_COMPTE_DESACTIVE,
  "auth/too-many-requests":
    "Trop de tentatives. Patientez quelques minutes ou réinitialisez votre mot de passe.",
  "auth/network-request-failed":
    "Pas de connexion internet. Vérifiez le réseau et réessayez.",
  "auth/timeout": "Pas de connexion internet. Vérifiez le réseau et réessayez.",
  "auth/internal-error": "Erreur du serveur. Réessayez dans un instant.",
  "auth/user-token-expired": MESSAGE_FIN_SESSION,
  "auth/invalid-user-token": MESSAGE_FIN_SESSION,
  "auth/user-mismatch": MESSAGE_FIN_SESSION,
  "auth/requires-recent-login": "Votre session a expiré. Reconnectez-vous.",
  "auth/operation-not-allowed":
    "Ce mode de connexion n'est pas activé. Contactez l'administrateur.",
  "permission-denied": "Accès refusé. Contactez l'administrateur.",
  unavailable: "Serveur injoignable. Vérifiez votre connexion internet.",
};

/** Code d'une erreur Firebase (ou chaîne vide). */
export function codeErreur(error: unknown): string {
  return typeof error === "object" && error && "code" in error
    ? String((error as { code: unknown }).code)
    : "";
}

/** Message français pour un code d'erreur de connexion (jamais le code brut). */
export function messageAuth(code: string): string {
  return MESSAGES[code] ?? MESSAGE_ERREUR;
}

const RESEAU = new Set([
  "auth/network-request-failed",
  "auth/timeout",
  "unavailable",
  "deadline-exceeded",
  "hors-ligne",
]);
const FIN_SESSION = new Set([
  "auth/user-token-expired",
  "auth/invalid-user-token",
  "auth/user-disabled",
  "auth/user-not-found",
  "auth/user-mismatch",
]);

/** Réseau absent (on garde la session), session terminée par le serveur, ou autre. */
export function genreErreur(code: string): "reseau" | "session" | "autre" {
  if (RESEAU.has(code)) return "reseau";
  if (FIN_SESSION.has(code)) return "session";
  return "autre";
}

/** Une lecture refusée par les règles peut venir d'un compte désactivé ou de droits changés. */
export const DELAI_VERIFICATION = 60_000;
let verificateur: (() => void) | null = null;
let derniere = -Infinity;

/** Le contexte de connexion fournit la vérification (jeton relu au serveur). */
export function surAccesRefuse(f: () => void): () => void {
  verificateur = f;
  derniere = -Infinity;
  return () => {
    if (verificateur === f) verificateur = null;
  };
}

/**
 * À appeler sur chaque erreur d'écoute : un « accès refusé » relance la vérification de la
 * session (au plus une fois par minute). Renvoie true si la vérification est lancée.
 */
export function signalerErreur(
  error: unknown,
  maintenant = Date.now(),
): boolean {
  const code = codeErreur(error).replace(/^firestore\//, "");
  if (code !== "permission-denied" || !verificateur) return false;
  if (maintenant - derniere < DELAI_VERIFICATION) return false;
  derniere = maintenant;
  verificateur();
  return true;
}
