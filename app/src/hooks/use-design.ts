/**
 * Tout ce qu'il faut pour dessiner un composant : verre, en clair ou en sombre.
 *
 *   const { colors, elevation, scheme } = useDesign();
 */
import { useMemo } from "react";

import {
  Colors,
  Elevation,
  OmbreSurFond,
  type ColorScheme,
} from "@/constants/theme";
import { useAppStyle } from "@/hooks/use-app-style";
import { useColorScheme } from "@/hooks/use-color-scheme";

type Palette = { [K in keyof (typeof Colors)["light"]]: string };

type Design = {
  /** Surfaces en verre (toujours) */
  isGlass: true;
  /** Style iOS : listes groupées (toujours) */
  isIos: true;
  scheme: ColorScheme;
  colors: Palette;
  elevation: (typeof Elevation)[ColorScheme];
  /** Le fond est une image : le texte posé dessus est blanc et ombré */
  fondImage: boolean;
};

export function useDesign(): Design {
  const { fondEcran, photo } = useAppStyle();
  const scheme: ColorScheme = useColorScheme();
  const fondImage =
    fondEcran === "soleil" || (fondEcran === "photo" && !!photo);
  const colors = useMemo<Palette>(() => {
    const base = Colors[scheme];
    // Sur un fond uni ou dégradé, le texte posé dessus est celui de l'interface
    return fondImage ? base : { ...base, surFond: base.text };
  }, [scheme, fondImage]);
  return {
    isGlass: true,
    isIos: true,
    scheme,
    colors,
    elevation: Elevation[scheme],
    fondImage,
  };
}

/** Style d'un texte posé directement sur le fond d'écran (lisible sur la photo ou le ciel) */
export function useTexteSurFond() {
  const { colors, fondImage } = useDesign();
  return [{ color: colors.surFond }, fondImage && OmbreSurFond];
}
