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
import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import { useAppStyle } from "@/hooks/use-app-style";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { avecAlpha } from "@/constants/theme";
import { accentLisible, texteSur } from "@/lib/technicien";

/** Couleur d'accent d'une partie de l'écran (fiche d'un événement : couleur du technicien) */
const CouleurLocaleContext = createContext<string | undefined>(undefined);

/**
 * Tout ce qui est dedans prend `couleur` (une nuance lisible) à la place de l'accent de
 * l'appli : boutons, champs, icônes… en verre comme en normal. Sans couleur : rien ne change.
 */
export function CouleurLocale({
  couleur,
  children,
}: {
  couleur?: string;
  children: ReactNode;
}) {
  return createElement(
    CouleurLocaleContext.Provider,
    { value: couleur },
    children,
  );
}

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
  const locale = useContext(CouleurLocaleContext);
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
    const palette = (
      verre
        ? {
            ...ios,
            ...VerreColors[scheme],
            ...(marine ? SurfacesMarine.verreDark : {}),
          }
        : ios
    ) as Palette;
    if (!locale) return palette;
    const accent = accentLisible(locale, scheme);
    return {
      ...palette,
      primary: accent,
      primaryPressed: avecAlpha(accent, 0.85),
      primarySoft: avecAlpha(locale, scheme === "dark" ? 0.26 : 0.16),
      onPrimary: texteSur(accent),
    };
  }, [base, fond, scheme, verre, locale]);
  return {
    isGlass: verre,
    isIos: true,
    scheme,
    colors,
    elevation: Elevation[scheme],
  };
}
