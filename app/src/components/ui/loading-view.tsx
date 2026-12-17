import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { AppBackground } from "@/components/ui/app-background";
import { useSurface } from "@/components/ui/glass-surface";
import { MaxContentWidth, Radius, Spacing, Type } from "@/constants/theme";
import { useChromeInsets } from "@/hooks/use-chrome-insets";
import { useDesign } from "@/hooks/use-design";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

export type LoadingViewProps = {
  /** Texte de chargement (défaut « Chargement… ») */
  message?: string;
  /**
   * « liste » (défaut) : cartes grises qui respirent, à la place de la page qui arrive ;
   * « roue » : indicateur tournant au centre (connexion, itinéraire…).
   */
  forme?: "liste" | "roue";
};

/** Chargement plein écran : squelette de la page qui arrive, ou roue. */
export function LoadingView({
  message = "Chargement…",
  forme = "liste",
}: LoadingViewProps) {
  const { colors } = useDesign();
  if (forme === "roue")
    return (
      <View
        style={styles.container}
        accessibilityRole="progressbar"
        accessibilityLabel={message}
      >
        <AppBackground />
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.text, { color: colors.textSecondary }]}>
          {message}
        </Text>
      </View>
    );
  return <Squelette message={message} />;
}

/** Cartes grises qui respirent (opacité 0,45 ↔ 1), le temps que les données arrivent. */
function Squelette({ message }: { message: string }) {
  const { colors } = useDesign();
  const chrome = useChromeInsets();
  const reduce = useReduceMotion();
  const surface = useSurface({ variant: "card" });
  const t = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    t.value = withRepeat(
      withTiming(0.45, { duration: 800, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [reduce, t]);
  const respire = useAnimatedStyle(() => ({ opacity: t.value }));
  const barre = (largeur: `${number}%`, hauteur = 14) => (
    <View
      style={[
        styles.barre,
        {
          width: largeur,
          height: hauteur,
          backgroundColor: colors.backgroundSelected,
        },
      ]}
    />
  );
  return (
    <View
      style={styles.flex}
      accessibilityRole="progressbar"
      accessibilityLabel={message}
    >
      <AppBackground />
      <Animated.View
        style={[
          styles.page,
          { paddingTop: chrome.top + Spacing.three },
          respire,
        ]}
      >
        <Text style={[styles.text, { color: colors.textSecondary }]}>
          {message}
        </Text>
        {barre("55%", 28)}
        <View style={styles.tuiles}>
          {[0, 1].map((i) => (
            <View key={i} style={[styles.tuile, surface.style]}>
              {surface.layers}
              {barre("40%", 26)}
              {barre("75%")}
            </View>
          ))}
        </View>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.carte, surface.style]}>
            {surface.layers}
            {barre("35%")}
            {barre("80%", 18)}
            {barre("60%")}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.three,
  },
  page: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  tuiles: { flexDirection: "row", gap: Spacing.two },
  tuile: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.two,
    alignItems: "center",
  },
  carte: { padding: Spacing.three, gap: Spacing.two },
  barre: { borderRadius: Radius.small },
  text: { fontSize: Type.body },
});
