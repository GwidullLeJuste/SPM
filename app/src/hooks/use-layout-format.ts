import { useWindowDimensions } from "react-native";

import { Layout } from "@/constants/theme";

/**
 * Selon la place disponible, sur téléphone comme sur le web (iPhone Duo ouvert, Mac, iPad) :
 * - 'mobile' : moins de 600 px de large, ou peu de hauteur ;
 * - 'desktop-compact' : de 600 à 1024 px → barre latérale réduite aux icônes ;
 * - 'desktop' : 1024 px et plus → barre latérale complète.
 */
type LayoutFormat = "mobile" | "desktop" | "desktop-compact";

/** Hauteur sous laquelle un écran couché est un téléphone en paysage (pas un ordinateur). */
const HAUTEUR_TELEPHONE = 500;

export function useLayoutFormat(): LayoutFormat {
  const { width, height } = useWindowDimensions();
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
