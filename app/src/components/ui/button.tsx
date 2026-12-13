import type { ReactNode } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** Affiche un indicateur et désactive le bouton */
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** 'large' (défaut, 56 px) ou 'medium' (MinTouchSize) */
  size?: "large" | "medium";
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: ReactNode;
};

/**
 * Bouton en pilule (style iOS, avec ou sans verre).
 * primary = plein accent, secondary = surface (verre / doux) texte accent, danger = plein rouge,
 * ghost = texte seul.
 */
export function Button({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  size = "large",
  fullWidth = false,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const { isGlass, colors, elevation } = useDesign();
  const inactive = disabled || loading;
  const radius = Radius.pill;
  // Effet verre : boutons de couleur en verre teinté (comme iOS 26)
  const teinte =
    variant === "primary"
      ? colors.primary
      : variant === "danger"
        ? colors.danger
        : undefined;
  const glassControl = useSurface({ variant: "control", radius, teinte });

  const palette = {
    primary: {
      bg: colors.primary,
      pressed: colors.primaryPressed,
      fg: colors.onPrimary,
      border: colors.primary,
    },
    secondary: isGlass
      ? {
          bg: undefined,
          pressed: colors.primarySoft,
          fg: colors.primary,
          border: undefined,
        }
      : {
          // iOS : bouton teinté (fond léger de l'accent, sans bordure)
          bg: colors.primarySoft,
          pressed: colors.backgroundSelected,
          fg: colors.primary,
          border: "transparent",
        },
    danger: {
      bg: colors.danger,
      pressed: colors.danger,
      fg: colors.onDanger,
      border: colors.danger,
    },
    ghost: {
      bg: "transparent",
      pressed: colors.backgroundSelected,
      fg: colors.primary,
      border: "transparent",
    },
  }[variant];
  const useGlass = isGlass && variant !== "ghost";
  const teinteVerre = useGlass && !!teinte;

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={6}
      style={({ pressed: down, hovered }) => {
        const pressed = down || hovered;
        return [
          styles.base,
          useGlass ? glassControl.style : null,
          {
            borderRadius: radius,
            minHeight: size === "large" ? 56 : MinTouchSize,
          },
          teinteVerre
            ? null // la couleur vient du verre teinté
            : pressed
              ? { backgroundColor: palette.pressed }
              : palette.bg
                ? { backgroundColor: palette.bg }
                : null,
          teinteVerre &&
            !inactive && {
              boxShadow: `${elevation.accent}, ${glassControl.style.boxShadow}`,
            },
          {
            opacity:
              inactive && !loading
                ? 0.5
                : pressed && (variant === "danger" || teinteVerre)
                  ? 0.85
                  : 1,
          },
          fullWidth && styles.fullWidth,
          style,
        ];
      }}
    >
      {useGlass ? glassControl.layers : null}
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={palette.fg} />
        ) : (
          icon && <Icon name={icon} size={22} color={palette.fg} />
        )}
        <Text style={[styles.label, { color: palette.fg }]} numberOfLines={2}>
          {title}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    justifyContent: "center",
    alignItems: "center",
  },
  fullWidth: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  label: { fontSize: Type.bodyLarge, fontWeight: "600", textAlign: "center" },
});
