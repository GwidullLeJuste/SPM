/**
 * Tout ce qu'il faut pour dessiner un composant : style iOS, avec ou sans verre,
 * en clair ou en sombre.
 *
 *   const { isGlass, colors, elevation, scheme } = useDesign();
 */
import {
  Colors,
  Elevation,
  FONDS,
  IosColors,
  SurfacesMarine,
  VerreColors,
  type ColorScheme,
} from "@/constants/theme";
import { useMemo } from "react";

import { useAppStyle } from "@/hooks/use-app-style";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Palette = { [K in keyof (typeof Colors)["light"]]: string };

export type Design = {
  /** Couche verre (surfaces translucides) par-dessus le style iOS */
  isGlass: boolean;
  /** Style iOS : listes groupées, couleurs système d'Apple (toujours vrai) */
  isIos: true;
  scheme: ColorScheme;
  colors: Palette;
  elevation: (typeof Elevation)[ColorScheme];
};

export function useDesign(): Design {
  const { verre, fond } = useAppStyle();
  const scheme: ColorScheme = useColorScheme() === "dark" ? "dark" : "light";
  const base = Colors[scheme];
  const colors = useMemo<Palette>(() => {
    const avecFond =
      fond === "bleu" ? base : { ...base, ...FONDS[fond][scheme] };
    // iOS : fonds et libellés système, seul l'accent du thème est gardé
    const marine = fond === "marine" && scheme === "dark";
    const ios = {
      ...avecFond,
      // Taches du fond verre : couleur d'accent, sauf en Marine (bleu sous l'or)
      ...(fond === "marine" ? {} : { bgGlow: avecFond.primary }),
      ...IosColors[scheme],
      ...(marine ? SurfacesMarine.dark : {}),
    };
    return (
      verre
        ? {
            ...ios,
            ...VerreColors[scheme],
            ...(marine ? SurfacesMarine.verreDark : {}),
          }
        : ios
    ) as Palette;
  }, [base, fond, scheme, verre]);
  return {
    isGlass: verre,
    isIos: true,
    scheme,
    colors,
    elevation: Elevation[scheme],
  };
}
