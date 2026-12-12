/**
 * Espace occupé par l'habillage flottant (bulle d'en-tête en haut s'il y en a une, sinon la zone sûre ; barre d'onglets en bas).
 * Le composant <Screen> l'applique tout seul ; à utiliser pour une FlatList / SectionList
 * plein écran : contentContainerStyle={{ paddingTop: top, paddingBottom: bottom }}.
 */
import { use } from 'react';
import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements/Header/HeaderHeightContext';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useChromeInsets(): { top: number; bottom: number } {
  const safe = useSafeAreaInsets();
  // Sans en-tête (onglets), on garde au moins la zone de l'heure / de l'encoche
  const top = Math.max(use(HeaderHeightContext) ?? 0, safe.top);
  const bottom = use(BottomTabBarHeightContext) ?? 0;
  return { top, bottom };
}
