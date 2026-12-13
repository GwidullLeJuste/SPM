import type { PropsWithChildren } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
} from "react-native-reanimated";

import { Motion } from "@/constants/theme";

export type AppearProps = PropsWithChildren<{
  /** Position dans la liste : décale l'apparition (effet « en cascade ») */
  index?: number;
  style?: StyleProp<ViewStyle>;
}>;

/**
 * Animation d'entrée douce (fondu + léger glissement), en cascade selon `index`.
 * Désactivée sur le web : les animations d'entrée de Reanimated y faussent la mise en page.
 */
export function appearAnimation(index = 0) {
  if (Platform.OS === "web") return undefined;
  return FadeInDown.duration(Motion.duration.normal)
    .easing(Easing.bezier(...Motion.bezier))
    .delay(Math.min(index, 12) * Motion.stagger)
    .withInitialValues({
      opacity: 0,
      transform: [{ translateY: Motion.slide }],
    })
    .reduceMotion(ReduceMotion.System);
}

/** Fait apparaître son contenu en fondu + glissement (une seule fois, au montage). */
export function Appear({ index = 0, style, children }: AppearProps) {
  if (Platform.OS === "web") return <View style={style}>{children}</View>;
  return (
    <Animated.View entering={appearAnimation(index)} style={style}>
      {children}
    </Animated.View>
  );
}
