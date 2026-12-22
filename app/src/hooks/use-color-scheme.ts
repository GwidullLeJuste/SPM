import { useSyncExternalStore } from "react";
import { useColorScheme as useSystemScheme } from "react-native";

import { ecouterApparence, lireApparence } from "@/lib/apparence";

/** Mode de l'appli : celui du téléphone, sauf choix imposé dans les Paramètres. */
export function useColorScheme(): "light" | "dark" {
  const apparence = useSyncExternalStore(
    ecouterApparence,
    lireApparence,
    lireApparence,
  );
  const systeme = useSystemScheme();
  if (apparence === "auto") return systeme === "dark" ? "dark" : "light";
  return apparence === "sombre" ? "dark" : "light";
}
