/**
 * Petite liste de choix (« Appeler / Message », « Plans / Google Maps / Waze »).
 * iPhone : feuille d'actions du système ; Android : boîte de dialogue ; web : fenêtre dans l'app
 * (components/choice-sheet.web), toujours au-dessus des fiches déjà ouvertes.
 */
import { ActionSheetIOS, Alert, Platform } from "react-native";

import type { IconName } from "@/components/ui/icon";

export type Choice = {
  label: string;
  icon?: IconName;
  run: () => void;
  testID?: string;
};
export type ChoiceRequest = {
  title: string;
  message?: string;
  choices: Choice[];
};

type Listener = (r: ChoiceRequest | null) => void;
const listeners = new Set<Listener>();

export function onChoice(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function closeChoice(): void {
  listeners.forEach((l) => l(null));
}

export function askChoice(req: ChoiceRequest): void {
  const { choices } = req;
  if (!choices.length) return;
  if (Platform.OS === "web") {
    listeners.forEach((l) => l(req));
    return;
  }
  if (choices.length === 1) {
    choices[0].run();
    return;
  }
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: req.title,
        message: req.message,
        options: [...choices.map((c) => c.label), "Annuler"],
        cancelButtonIndex: choices.length,
      },
      (i) => {
        if (i < choices.length) choices[i].run();
      },
    );
    return;
  }
  Alert.alert(req.title, req.message, [
    ...choices.slice(0, 2).map((c) => ({ text: c.label, onPress: c.run })),
    { text: "Annuler", style: "cancel" as const },
  ]);
}
