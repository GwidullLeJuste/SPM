/** Message bref en bas de l'écran (« Adresse mail copiée »). */
import { Alert, Platform, ToastAndroid } from "react-native";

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
  else if (Platform.OS === "ios") Alert.alert(message);
  else listeners.forEach((l) => l(message));
}
