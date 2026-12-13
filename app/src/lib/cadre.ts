/**
 * Page ouverte dans un cadre (la démo dans l'aperçu de Claude) : le bas du cadre peut être
 * recouvert par la barre de l'application qui l'affiche et ne plus recevoir les touchers.
 * Les barres et boutons du bas remontent alors au-dessus de cette zone.
 */
import { Platform } from "react-native";

const dansUnCadre = (() => {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

/** Place à laisser libre en bas de l'écran (0 dans l'application) */
export const MARGE_BAS_CADRE = dansUnCadre ? 96 : 0;
