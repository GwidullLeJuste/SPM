/** Téléphone, système et version de l'appli, joints automatiquement à un signalement. */
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

import type { Retour } from "@/types/models";

export function contexteAppareil(): Retour["contexte"] {
  const systeme =
    Platform.OS === "web"
      ? "web"
      : `${Platform.OS} ${Device.osVersion ?? ""}`.trim();
  return {
    plateforme: systeme.slice(0, 60),
    appareil: (Device.modelName ?? "").slice(0, 80),
    version: (Constants.expoConfig?.version ?? "").slice(0, 20),
  };
}
