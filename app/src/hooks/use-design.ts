/**
 * Tout ce qu'il faut pour dessiner un composant dans l'une des 4 versions
 * (Verre / Classique × clair / sombre).
 *
 *   const { isGlass, colors, elevation, scheme } = useDesign();
 */
import { Colors, Elevation, FONDS, type ColorScheme } from "@/constants/theme";
import { useMemo } from "react";

import { useAppStyle, type AppStyle } from "@/hooks/use-app-style";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Palette = { [K in keyof (typeof Colors)["light"]]: string };

export type Design = {
  style: AppStyle;
  isGlass: boolean;
  scheme: ColorScheme;
  colors: Palette;
  elevation: (typeof Elevation)[ColorScheme];
};

export function useDesign(): Design {
  const { style, fond } = useAppStyle();
  const scheme: ColorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const base = Colors[scheme];
  const colors = useMemo<Palette>(
    () => (fond === "bleu" ? base : { ...base, ...FONDS[fond][scheme] }),
    [base, fond, scheme],
  );
  return {
    style,
    isGlass: style === "verre",
    scheme,
    colors,
    elevation: Elevation[scheme],
  };
}
