import { Platform, useWindowDimensions } from "react-native";

import { Layout } from "@/constants/theme";

/**
 * - 'mobile' : téléphone / tablette (portrait) et web étroit (< 700 px) ;
 * - 'desktop-compact' : web entre 700 et 1024 px → barre latérale réduite aux icônes ;
 * - 'desktop' : web ≥ 1024 px → barre latérale complète, colonne centrée.
 */
export type LayoutFormat = "mobile" | "desktop" | "desktop-compact";

/** Hauteur sous laquelle un écran couché est un téléphone en paysage (pas un ordinateur). */
const HAUTEUR_TELEPHONE = 500;

export function useLayoutFormat(): LayoutFormat {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== "web") return "mobile";
  // Téléphone tourné : on garde la barre d'onglets en bas
  if (height < HAUTEUR_TELEPHONE) return "mobile";
  if (width >= Layout.desktopBreakpoint) return "desktop";
  if (width >= Layout.sidebarBreakpoint) return "desktop-compact";
  return "mobile";
}

/** true sur un téléphone tenu en paysage (écran plus large que haut, peu de hauteur). */
export function useIsPaysage(): boolean {
  const { width, height } = useWindowDimensions();
  return width > height && height < HAUTEUR_TELEPHONE;
}

/** true sur ordinateur (barre latérale, complète ou réduite). */
export function useIsDesktop(): boolean {
  return useLayoutFormat() !== "mobile";
}
