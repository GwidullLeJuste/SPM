import { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Motion, Radius, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

const PADDING = 4;
const GAP = 4;

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  icon?: IconName;
  accessibilityLabel?: string;
};

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Décrit le choix pour VoiceOver / TalkBack (ex. « Vue ») */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Choix exclusif entre 2 à 4 options (ex. Jour / Semaine). Segment actif en pilule accent doux,
 * qui glisse d'une option à l'autre.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  style,
  testID,
}: SegmentedControlProps<T>) {
  const { isGlass, isIos, colors, scheme } = useDesign();
  const radius = isGlass ? Radius.pill : Radius.medium;
  const surface = useSurface({ variant: "control", radius });
  const reduce = useReduceMotion();
  const [largeur, setLargeur] = useState(0);
  const n = Math.max(options.length, 1);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const segment = largeur ? (largeur - 2 * PADDING - GAP * (n - 1)) / n : 0;
  const x = useSharedValue(0);
  const premier = useSharedValue(true);
  useEffect(() => {
    if (!segment) return;
    const cible = PADDING + index * (segment + GAP);
    // Première mesure : la pilule se pose sans glisser
    if (premier.value || reduce) {
      premier.value = false;
      x.value = cible;
      return;
    }
    x.value = withTiming(cible, {
      duration: Motion.duration.fast,
      easing: Easing.bezier(...Motion.bezier),
    });
  }, [index, segment, reduce, x, premier]);
  const pilule = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, surface.style, style]}
      onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}
    >
      {surface.layers}
      {segment ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pilule,
            { width: segment, borderRadius: radius - 4 },
            { backgroundColor: colors.primarySoft },
            // iOS : pastille blanche légèrement ombrée (grise en sombre,
            // claire et translucide avec l'effet verre)
            isIos && {
              backgroundColor: isGlass
                ? scheme === "dark"
                  ? "rgba(255, 255, 255, 0.22)"
                  : "rgba(255, 255, 255, 0.88)"
                : scheme === "dark"
                  ? "#636366"
                  : colors.card,
              boxShadow: "0px 2px 6px rgba(0, 0, 0, 0.12)",
            },
            pilule,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <PressableScale
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="radio"
            accessibilityLabel={opt.accessibilityLabel ?? opt.label}
            accessibilityState={{ selected, checked: selected }}
            style={[styles.segment, { borderRadius: radius - 4 }]}
          >
            {opt.icon ? (
              <Icon
                name={opt.icon}
                size={18}
                color={
                  selected && !isIos ? colors.primary : colors.textSecondary
                }
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: selected && !isIos ? colors.primary : colors.text },
                selected && styles.bold,
              ]}
            >
              {opt.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    padding: PADDING,
    gap: GAP,
    alignSelf: "stretch",
  },
  pilule: { position: "absolute", top: PADDING, bottom: PADDING, left: 0 },
  segment: {
    flex: 1,
    minHeight: MinTouchSize - 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  label: { fontSize: Type.body - 1, fontWeight: "500" },
  bold: { fontWeight: "700" },
});
