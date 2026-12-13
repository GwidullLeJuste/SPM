import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type ChipProps = {
  label: string;
  /** Filtre actif : rempli en accent doux */
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Compteur affiché après le libellé */
  count?: number;
  /** 'danger' : chip rouge quand sélectionnée (ex. « En retard ») */
  tone?: "primary" | "danger";
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Puce de filtre (bascule). 44 px visibles, zone tactile 52 px. */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  count,
  tone = "primary",
  accessibilityLabel,
  style,
  testID,
}: ChipProps) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control", radius: Radius.pill });
  const on =
    tone === "danger"
      ? { bg: colors.dangerSoft, fg: colors.danger }
      : { bg: colors.primarySoft, fg: colors.primary };
  const fg = selected ? on.fg : colors.text;

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ??
        (count !== undefined ? `${label}, ${count}` : label)
      }
      accessibilityState={{ selected }}
      style={({ pressed, hovered }) => [
        styles.chip,
        selected
          ? { backgroundColor: on.bg, borderWidth: 1, borderColor: on.fg }
          : surface.style,
        (pressed || hovered) && !selected
          ? { backgroundColor: colors.backgroundSelected }
          : null,
        style,
      ]}
    >
      {selected ? null : surface.layers}
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text
        style={[styles.label, { color: fg }, selected && styles.bold]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {count !== undefined ? (
        <View
          style={[
            styles.count,
            { backgroundColor: selected ? on.fg : colors.backgroundSelected },
          ]}
        >
          <Text
            style={[
              styles.countText,
              { color: selected ? colors.card : colors.textSecondary },
            ]}
          >
            {count}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    alignSelf: "flex-start",
  },
  label: { fontSize: Type.small + 1, fontWeight: "500" },
  bold: { fontWeight: "700" },
  count: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: 13, fontWeight: "700" },
});
