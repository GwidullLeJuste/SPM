/**
 * Espace occupé par l'habillage flottant (bulle d'en-tête en haut, barre d'onglets en bas).
 * Le composant <Screen> l'applique tout seul ; à utiliser pour une FlatList / SectionList
 * plein écran : contentContainerStyle={{ paddingTop: top, paddingBottom: bottom }}.
 */
import { use } from 'react';
import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';

export function useChromeInsets(): { top: number; bottom: number } {
  const top = use(HeaderHeightContext) ?? 0;
  const bottom = use(BottomTabBarHeightContext) ?? 0;
  return { top, bottom };
}
