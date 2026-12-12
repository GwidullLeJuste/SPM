import { Platform, useWindowDimensions } from 'react-native';

import { Layout } from '@/constants/theme';

/**
 * - 'mobile' : téléphone / tablette (portrait) et web étroit (< 700 px) ;
 * - 'desktop-compact' : web entre 700 et 1024 px → barre latérale réduite aux icônes ;
 * - 'desktop' : web ≥ 1024 px → barre latérale complète, colonne centrée.
 */
export type LayoutFormat = 'mobile' | 'desktop' | 'desktop-compact';

export function useLayoutFormat(): LayoutFormat {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web') return 'mobile';
  if (width >= Layout.desktopBreakpoint) return 'desktop';
  if (width >= Layout.sidebarBreakpoint) return 'desktop-compact';
  return 'mobile';
}

/** true sur ordinateur (barre latérale, complète ou réduite). */
export function useIsDesktop(): boolean {
  return useLayoutFormat() !== 'mobile';
}
