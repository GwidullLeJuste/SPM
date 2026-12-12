import type { PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Motion } from '@/constants/theme';

export type AppearProps = PropsWithChildren<{
  /** Position dans la liste : décale l'apparition (effet « en cascade ») */
  index?: number;
  style?: StyleProp<ViewStyle>;
}>;

/** Animation d'entrée douce (fondu + léger glissement), en cascade selon `index`. */
export function appearAnimation(index = 0) {
  return FadeInDown.duration(Motion.duration.normal)
    .easing(Easing.bezier(...Motion.bezier))
    .delay(Math.min(index, 12) * Motion.stagger)
    .withInitialValues({ opacity: 0, transform: [{ translateY: Motion.slide }] })
    .reduceMotion(ReduceMotion.System);
}

/** Fait apparaître son contenu en fondu + glissement (une seule fois, au montage). */
export function Appear({ index = 0, style, children }: AppearProps) {
  return (
    <Animated.View entering={appearAnimation(index)} style={style}>
      {children}
    </Animated.View>
  );
}
