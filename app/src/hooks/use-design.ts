/**
 * Tout ce qu'il faut pour dessiner un composant dans l'une des 4 versions
 * (Verre / Classique × clair / sombre).
 *
 *   const { isGlass, colors, elevation, scheme } = useDesign();
 */
import {
  Colors,
  Elevation,
  FONDS,
  IosColors,
  type ColorScheme,
} from "@/constants/theme";
import { useMemo } from "react";

import { useAppStyle, type AppStyle } from "@/hooks/use-app-style";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Palette = { [K in keyof (typeof Colors)["light"]]: string };

export type Design = {
  style: AppStyle;
  isGlass: boolean;
  /** Style iOS : listes groupées, couleurs système d'Apple */
  isIos: boolean;
  scheme: ColorScheme;
  colors: Palette;
  elevation: (typeof Elevation)[ColorScheme];
};

export function useDesign(): Design {
  const { style, fond } = useAppStyle();
  const scheme: ColorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const base = Colors[scheme];
  const colors = useMemo<Palette>(() => {
    const avecFond =
      fond === "bleu" ? base : { ...base, ...FONDS[fond][scheme] };
    if (style !== "ios") return avecFond;
    // iOS : fonds et libellés système, seul l'accent du thème est gardé
    return { ...avecFond, ...IosColors[scheme] } as Palette;
  }, [base, fond, scheme, style]);
  return {
    style,
    isGlass: style === "verre",
    isIos: style === "ios",
    scheme,
    colors,
    elevation: Elevation[scheme],
  };
}
