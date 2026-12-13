/**
 * Choix replié : une ligne montre le réglage actuel (aperçu + nom) ; un appui déroule les choix.
 */
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeInUp,
  ReduceMotion,
} from "react-native-reanimated";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { MinTouchSize, Motion, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

type Props = {
  label: string;
  /** Nom du choix actuel */
  valeur: string;
  /** Petit aperçu du choix actuel (pastille de couleur) */
  apercu?: ReactNode;
  children: ReactNode;
  testID?: string;
};

export function Deroulant({ label, valeur, apercu, children, testID }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const { colors } = useDesign();
  const surface = useSurface({ variant: "card" });
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setOuvert((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        accessibilityLabel={`${label} : ${valeur}, ${ouvert ? "replier" : "changer"}`}
        style={({ pressed }) => [
          styles.tete,
          surface.style,
          pressed && { opacity: 0.7 },
        ]}
        testID={testID}
      >
        {surface.layers}
        <View style={styles.flex}>
          <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
          <View style={styles.ligne}>
            {apercu}
            <Text
              style={[styles.valeur, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {valeur}
            </Text>
          </View>
        </View>
        <Icon
          name={Icons.chevronDown}
          size={22}
          color={colors.textSecondary}
          style={{ transform: [{ rotate: ouvert ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {ouvert ? (
        <Animated.View
          entering={FadeInUp.duration(Motion.duration.fast)
            .easing(Easing.bezier(...Motion.bezier))
            .reduceMotion(ReduceMotion.System)}
          style={styles.corps}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  flex: { flex: 1, gap: 2 },
  tete: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize + 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
  valeur: { fontSize: Type.small, flexShrink: 1 },
  corps: { gap: Spacing.two },
});
