import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
} from "react-native-reanimated";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Motion, Radius, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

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

/** Choix exclusif entre 2 à 4 options (ex. Jour / Semaine). Segment actif en pilule accent doux. */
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

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, surface.style, style]}
    >
      {surface.layers}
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
            {selected ? (
              <Animated.View
                entering={FadeIn.duration(Motion.duration.fast)
                  .easing(Easing.bezier(...Motion.bezier))
                  .reduceMotion(ReduceMotion.System)}
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderRadius: radius - 4,
                    backgroundColor: colors.primarySoft,
                  },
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
                ]}
              />
            ) : null}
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
  track: { flexDirection: "row", padding: 4, gap: 4, alignSelf: "stretch" },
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
