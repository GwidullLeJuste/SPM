/**
 * Web : pas de trousseau biométrique accessible. Le navigateur (Safari, Chrome) propose
 * lui-même d'enregistrer le mot de passe et de le remplir avec Face ID / empreinte,
 * grâce aux champs « username » et « current-password » de l'écran de connexion.
 */
export const biometricLabel = "Face ID";
export async function quickLoginAvailable(): Promise<boolean> {
  return false;
}
export async function savedLoginEmail(): Promise<string | null> {
  return null;
}
export async function saveLogin(
  _email: string,
  _password: string,
): Promise<void> {}
export async function loadLogin(): Promise<{
  email: string;
  password: string;
} | null> {
  return null;
}
export async function forgetLogin(): Promise<void> {}
