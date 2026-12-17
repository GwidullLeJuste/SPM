/**
 * Apple Watch : jeton de connexion (valable 1 h, pas à usage unique) pour connecter la
 * montre au compte (voir functions/src/montre). La montre ouvre ensuite sa propre session et fonctionne seule.
 */
import { appelServeur } from "./users";

export type ConnexionMontre = {
  jeton: string;
  apiKey: string;
  projet: string;
  region: string;
};

export async function jetonMontre(): Promise<ConnexionMontre> {
  const res = await appelServeur<Record<string, never>, { jeton: string }>(
    "montreJeton",
    {},
  );
  return {
    jeton: res.jeton,
    // Configuration publique (la même que celle de l'appli)
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
    projet: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    region: "europe-west1",
  };
}
