import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import {
  avecAlpha,
  ChiffresAlignes,
  Radius,
  Spacing,
  Type,
} from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type BadgeTone =
  | "neutral"
  | "primary"
  | "danger"
  | "success"
  | "warning";

export type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
};

/** Étiquette d'état (ex. « En retard » en rouge). Pilule dans les deux styles. */
export function Badge({ label, tone = "neutral", style }: BadgeProps) {
  const { colors, isGlass } = useDesign();
  const palette = {
    neutral: { bg: colors.backgroundSelected, fg: colors.text },
    primary: { bg: colors.primarySoft, fg: colors.primary },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg },
        // Style verre : teinte douce bordée de la couleur, comme les pastilles et boutons
        isGlass && tone !== "neutral"
          ? { borderWidth: 1, borderColor: avecAlpha(palette.fg, 0.55) }
          : null,
        style,
      ]}
      accessible
      accessibilityLabel={label}
    >
      <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      <Text
        style={[styles.text, ChiffresAlignes, { color: palette.fg }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.one,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  text: { fontSize: Type.caption, fontWeight: "700" },
});
