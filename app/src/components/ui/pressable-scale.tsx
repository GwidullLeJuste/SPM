import { useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Motion } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useKeyboardNavigation } from "@/hooks/use-input-modality";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const ease = Easing.bezier(...Motion.bezier);

export type PressState = {
  pressed: boolean;
  /** Survol à la souris (web / ordinateur) */
  hovered: boolean;
  /** Focus clavier (web) */
  focused: boolean;
};

export type PressableScaleProps = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: PressState) => ReactNode);
  /** Échelle quand on appuie (défaut 0.97) */
  pressedScale?: number;
  /** Rayon de l'anneau de focus (défaut : celui du style) */
  focusRadius?: number;
};

/**
 * Pressable de base du kit : se réduit légèrement (0.97) à l'appui (sans animation si
 * « Réduire les animations »), curseur main + états survol / focus clavier (anneau accent) sur le web.
 */
export function PressableScale({
  style,
  children,
  pressedScale = Motion.pressedScale,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  onFocus,
  onBlur,
  disabled,
  ...rest
}: PressableScaleProps) {
  const reduce = useReduceMotion();
  const keyboardNav = useKeyboardNavigation();
  const { colors } = useDesign();
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const state: PressState = {
    pressed,
    hovered: hovered && !disabled,
    focused: focused && keyboardNav,
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        if (!reduce)
          scale.set(
            withTiming(pressedScale, {
              duration: 120,
              easing: ease,
            }),
          );
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        scale.set(
          reduce
            ? 1
            : withTiming(1, { duration: Motion.duration.fast, easing: ease }),
        );
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        Platform.OS === "web"
          ? { cursor: disabled ? "auto" : "pointer", outlineWidth: 0 }
          : null,
        typeof style === "function" ? style(state) : style,
        state.focused
          ? {
              outlineWidth: 2.5,
              outlineStyle: "solid",
              outlineColor: colors.primary,
              outlineOffset: 2,
            }
          : null,
        animated,
      ]}
    >
      {typeof children === "function" ? children(state) : children}
    </AnimatedPressable>
  );
}
