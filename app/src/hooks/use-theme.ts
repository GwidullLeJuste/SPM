/**
 * Couleurs du schéma courant (clair / sombre suit le système).
 * Pour le style d'affichage (style iOS, avec ou sans verre) et les ombres : useDesign().
 */

import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export function useTheme() {
  const scheme = useColorScheme();
  const theme = scheme === "dark" ? "dark" : "light";

  return Colors[theme];
}
