/**
 * Tout ce qu'il faut pour dessiner un composant dans l'une des 4 versions
 * (Verre / Classique × clair / sombre).
 *
 *   const { isGlass, colors, elevation, scheme } = useDesign();
 */
import { Colors, Elevation, type ColorScheme } from '@/constants/theme';
import { useAppStyle, type AppStyle } from '@/hooks/use-app-style';
import { useColorScheme } from '@/hooks/use-color-scheme';

export type Design = {
  style: AppStyle;
  isGlass: boolean;
  scheme: ColorScheme;
  colors: (typeof Colors)[ColorScheme];
  elevation: (typeof Elevation)[ColorScheme];
};

export function useDesign(): Design {
  const { style } = useAppStyle();
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return {
    style,
    isGlass: style === 'verre',
    scheme,
    colors: Colors[scheme],
    elevation: Elevation[scheme],
  };
}
