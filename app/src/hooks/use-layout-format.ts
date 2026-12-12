import { useWindowDimensions } from 'react-native';

import { Layout } from '@/constants/theme';

export type LayoutFormat = {
  width: number;
  height: number;
  /** ≥ 700 px de large : paysage, tablette, pliable ouvert → onglets dans la bulle du haut */
  wide: boolean;
  /** Petit écran bas (écran externe d'un pliable à clapet ~360×380, téléphone très bas) */
  compact: boolean;
};

export function useLayoutFormat(): LayoutFormat {
  const { width, height } = useWindowDimensions();
  const wide = width >= Layout.wideBreakpoint;
  return { width, height, wide, compact: !wide && height < Layout.compactHeight };
}
