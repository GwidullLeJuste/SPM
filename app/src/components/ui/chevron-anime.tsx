import { useEffect } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Icon, type IconName } from "@/components/ui/icon";
import { Motion } from "@/constants/theme";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

type Props = {
  name: IconName;
  /** Ouvert : le chevron a tourné de `angle` degrés */
  open: boolean;
  /** Rotation une fois ouvert (180 pour ⌄, 90 pour ›) */
  angle: number;
  size: number;
  color: string;
};

/** Chevron qui tourne en douceur quand une section s'ouvre ou se replie (sans rebond). */
export function ChevronAnime({ name, open, angle, size, color }: Props) {
  const reduce = useReduceMotion();
  const t = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    const cible = open ? 1 : 0;
    t.set(
      reduce
        ? cible
        : withTiming(cible, {
            duration: Motion.duration.fast,
            easing: Easing.bezier(...Motion.bezier),
          }),
    );
  }, [open, reduce, t]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${t.value * angle}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <Icon name={name} size={size} color={color} />
    </Animated.View>
  );
}
