import { useSyncExternalStore } from "react";

import { ecouterApparence, lireApparence } from "@/lib/apparence";

/** Mode de l'appli (Paramètres), et non celui du téléphone. */
export function useColorScheme(): "light" | "dark" {
  const apparence = useSyncExternalStore(
    ecouterApparence,
    lireApparence,
    lireApparence,
  );
  return apparence === "sombre" ? "dark" : "light";
}
