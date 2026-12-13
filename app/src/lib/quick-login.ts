/**
 * Connexion rapide par Face ID / Touch ID / empreinte (téléphone) : l'e-mail et le mot de
 * passe sont gardés dans le trousseau sécurisé du téléphone (Keychain / Keystore), lisibles
 * seulement après reconnaissance biométrique, jamais envoyés ailleurs.
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const SECRET = "spm.login.secret";
const EMAIL = "spm.login.email"; // sans biométrie : sert seulement à savoir si c'est activé

const protectedOpts = (prompt: string): SecureStore.SecureStoreOptions => ({
  requireAuthentication: true,
  authenticationPrompt: prompt,
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
});

/** « Face ID » sur iPhone, « l'empreinte » ailleurs. */
export const biometricLabel = Platform.OS === "ios" ? "Face ID" : "l'empreinte";

export async function quickLoginAvailable(): Promise<boolean> {
  try {
    return (
      (await SecureStore.isAvailableAsync()) &&
      SecureStore.canUseBiometricAuthentication()
    );
  } catch {
    return false;
  }
}

/** E-mail enregistré pour la connexion rapide, ou null. */
export async function savedLoginEmail(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(EMAIL);
  } catch {
    return null;
  }
}

export async function saveLogin(
  email: string,
  password: string,
): Promise<void> {
  await SecureStore.setItemAsync(
    SECRET,
    JSON.stringify({ email: email.trim(), password }),
    protectedOpts(`Activer ${biometricLabel} pour SPM Bons`),
  );
  await SecureStore.setItemAsync(EMAIL, email.trim());
}

/** Demande Face ID puis renvoie les identifiants ; null si annulé ou absent. */
export async function loadLogin(): Promise<{
  email: string;
  password: string;
} | null> {
  try {
    const raw = await SecureStore.getItemAsync(
      SECRET,
      protectedOpts("Se connecter à SPM Bons"),
    );
    return raw
      ? (JSON.parse(raw) as { email: string; password: string })
      : null;
  } catch {
    return null;
  }
}

export async function forgetLogin(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(SECRET).catch(() => {}),
    SecureStore.deleteItemAsync(EMAIL).catch(() => {}),
  ]);
}
