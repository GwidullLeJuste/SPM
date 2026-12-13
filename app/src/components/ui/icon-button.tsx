import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Layout, MinTouchSize } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type IconButtonVariant = "glass" | "tinted" | "filled" | "plain";

export type IconButtonProps = {
  icon: IconName;
  /** Obligatoire : lu par VoiceOver / TalkBack (pas de texte visible) */
  accessibilityLabel: string;
  onPress?: () => void;
  /**
   * glass (défaut) : surface verre / bordée ; tinted : fond accent doux, icône accent ;
   * filled : fond accent plein ; plain : sans fond.
   */
  variant?: IconButtonVariant;
  /** Diamètre visible (défaut 44). La zone tactile fait toujours au moins 52 px. */
  size?: number;
  /** État « enfoncé » (bouton bascule) : rempli en accent */
  active?: boolean;
  /** Couleur de l'icône (défaut selon la variante) */
  color?: string;
  /** Pastille rouge (ex. éléments en retard) */
  dot?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Bouton rond à icône (44 px visibles, 52 px tactiles) — en-têtes, barres d'outils. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = "glass",
  size = Layout.headerButton,
  active = false,
  color,
  dot = false,
  disabled = false,
  accessibilityHint,
  style,
  testID,
}: IconButtonProps) {
  const { colors, isGlass } = useDesign();
  const surface = useSurface({ variant: "control", radius: size / 2 });
  // Effet verre : bouton plein en verre teinté de la couleur d'accent
  const teinte = useSurface({
    variant: "control",
    radius: size / 2,
    teinte: colors.primary,
  });
  const filled = variant === "filled" || active;
  const verreTeinte = isGlass && filled;
  const fg =
    color ??
    (filled
      ? colors.onPrimary
      : variant === "glass"
        ? colors.text
        : colors.primary);
  const slop = Math.max(0, Math.ceil((MinTouchSize - size) / 2));

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected: active }}
      style={({ pressed: down, hovered }) => {
        const pressed = down || hovered;
        return [
          styles.base,
          { width: size, height: size, borderRadius: size / 2 },
          variant === "glass" && !filled ? surface.style : null,
          variant === "tinted" && !filled
            ? { backgroundColor: colors.primarySoft }
            : null,
          verreTeinte ? teinte.style : null,
          filled && !verreTeinte ? { backgroundColor: colors.primary } : null,
          pressed && !filled
            ? { backgroundColor: colors.backgroundSelected }
            : null,
          pressed && filled && !verreTeinte
            ? { backgroundColor: colors.primaryPressed }
            : null,
          pressed && verreTeinte ? { opacity: 0.82 } : null,
          disabled && styles.disabled,
          style,
        ];
      }}
    >
      {variant === "glass" && !filled ? surface.layers : null}
      {verreTeinte ? teinte.layers : null}
      <Icon name={icon} size={Math.round(size * 0.5)} color={fg} />
      {dot ? (
        <View
          style={[
            styles.dot,
            { backgroundColor: colors.danger, borderColor: colors.card },
          ]}
        />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.45 },
  dot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
});
