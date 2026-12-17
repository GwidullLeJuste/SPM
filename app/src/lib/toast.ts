/** Message bref en bas de l'écran (« Adresse mail copiée »). */
import { AccessibilityInfo, Platform, ToastAndroid } from "react-native";

type Listener = (message: string) => void;
const listeners = new Set<Listener>();

export function onToast(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function showToast(message: string): void {
  if (Platform.OS === "android") ToastAndroid.show(message, ToastAndroid.SHORT);
  else {
    // iPhone et web : bulle qui s'efface seule (ToastHost) ; VoiceOver la lit aussi
    if (Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(message);
    listeners.forEach((l) => l(message));
  }
}
