import type { PropsWithChildren } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { appearAnimation } from "@/components/ui/appear";
import { useSurface } from "@/components/ui/glass-surface";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Spacing } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type CardProps = PropsWithChildren<{
  /** Rend la carte pressable (rôle bouton) */
  onPress?: () => void;
  /** Libellé lu par VoiceOver / TalkBack si pressable */
  accessibilityLabel?: string;
  /** Liseré coloré à gauche (ex. 'danger' pour un bon en retard) */
  accent?: "primary" | "danger" | "success" | "warning";
  /** Liseré d'une couleur libre (ex. couleur du technicien assigné) ; prioritaire sur accent */
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /**
   * Position dans une liste : la carte apparaît en fondu + glissement, en cascade.
   * Laisser vide pour une carte sans animation d'entrée.
   */
  index?: number;
}>;

/** Carte de contenu : verre translucide ou carte plate bordée, selon le style d'affichage. */
export function Card({
  children,
  onPress,
  accessibilityLabel,
  accent,
  accentColor,
  style,
  testID,
  index,
}: CardProps) {
  const { colors, isGlass, isIos } = useDesign();
  const surface = useSurface({ variant: "card" });

  const stripe =
    accentColor || accent ? (
      <View
        pointerEvents="none"
        style={[
          styles.stripe,
          isIos && styles.stripeIos,
          {
            backgroundColor: accentColor ?? colors[accent!],
          },
        ]}
      />
    ) : null;
  const base = [
    styles.card,
    surface.style,
    (accent || accentColor) && styles.withStripe,
  ];

  const content = onPress ? (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed, hovered }) => [
        base,
        (pressed || hovered) && {
          backgroundColor: isGlass
            ? colors.glassStrong
            : colors.backgroundSelected,
        },
        hovered && isGlass && { borderColor: colors.primary },
        style,
      ]}
    >
      {surface.layers}
      {stripe}
      {children}
    </PressableScale>
  ) : (
    <View testID={testID} style={[base, style]}>
      {surface.layers}
      {stripe}
      {children}
    </View>
  );

  if (index === undefined) return content;
  return (
    <Animated.View entering={appearAnimation(index)}>{content}</Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  // overflow caché : la bande suit l'arrondi de la carte au lieu de dépasser
  withStripe: { paddingLeft: Spacing.three + 8, overflow: "hidden" },
  stripe: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6 },
  // iOS : barre de couleur arrondie, comme les événements du Calendrier
  stripeIos: { left: 8, top: 12, bottom: 12, width: 4, borderRadius: 2 },
});
