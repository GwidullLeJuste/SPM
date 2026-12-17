import { useEffect, useRef, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Motion } from "@/constants/theme";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

type Props = {
  /** Ce qui est affiché (ex. le jour « 2026-12-17 ») : quand il change, le contenu glisse */
  cle: string;
  /** Distance du glissement (px, défaut 60) */
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * Contenu qui arrive par le côté quand `cle` change : de la droite si on avance (jour
 * suivant), de la gauche si on recule. Rien au premier affichage ni si « Réduire les animations ».
 */
export function Glisse({ cle, distance = 60, style, children }: Props) {
  const reduce = useReduceMotion();
  const avant = useRef(cle);
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  useEffect(() => {
    if (avant.current === cle) return;
    const sens = cle > avant.current ? 1 : -1;
    avant.current = cle;
    if (reduce) return;
    const opts = {
      duration: 420,
      easing: Easing.bezier(...Motion.bezier),
    };
    x.value = sens * distance;
    o.value = 0;
    x.value = withTiming(0, opts);
    o.value = withTiming(1, opts);
  }, [cle, distance, reduce, x, o]);
  const anime = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }],
  }));
  return <Animated.View style={[style, anime]}>{children}</Animated.View>;
}
