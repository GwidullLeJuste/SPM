/**
 * Apple Watch : jeton de connexion (valable 1 h, pas à usage unique) pour connecter la
 * montre au compte (voir functions/src/montre). La montre ouvre ensuite sa propre session et fonctionne seule.
 */
import { httpsCallable } from "firebase/functions";

import { functions } from "./firebase";
import { callableErrorMessage } from "./users";

export type ConnexionMontre = {
  jeton: string;
  apiKey: string;
  projet: string;
  region: string;
};

export async function jetonMontre(): Promise<ConnexionMontre> {
  try {
    const res = await httpsCallable<Record<string, never>, { jeton: string }>(
      functions,
      "montreJeton",
    )({});
    return {
      jeton: res.data.jeton,
      // Configuration publique (la même que celle de l'appli)
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
      projet: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
      region: "europe-west1",
    };
  } catch (e) {
    throw new Error(callableErrorMessage(e), { cause: e });
  }
}
