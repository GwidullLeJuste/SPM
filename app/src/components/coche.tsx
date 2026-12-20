/**
 * Coche de réussite : un rond vert arrive au centre (0,25 → 1, sans rebond), la coche suit,
 * puis le message ; le tout s'efface après 1,1 s. Rien ne bloque l'écran (pas de toucher).
 * « Réduire les animations » : affichée sans mouvement.
 */
import { useVerrouille } from "@/components/verrou";
import { useEffect, useState } from "react";
import { Platform, StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { Portail } from "@/components/portail";
import { Icon, Icons } from "@/components/ui/icon";
import { Motion, Spacing, Type } from "@/constants/theme";
import { nouveauCalque, useCalque } from "@/hooks/use-calque";
import { useDesign } from "@/hooks/use-design";
import { useReduceMotion } from "@/hooks/use-reduce-motion";
import { onCoche } from "@/lib/coche";

const ease = Easing.bezier(...Motion.bezier);
const TENUE = 1100;

export function CocheHost() {
  const verrouille = useVerrouille();
  const [coche, setCoche] = useState<{
    message: string;
    n: number;
    layer: HTMLElement | null;
  } | null>(null);
  useEffect(
    () =>
      onCoche((message) =>
        setCoche((c) => ({
          message,
          n: (c?.n ?? 0) + 1,
          layer:
            Platform.OS === "web"
              ? nouveauCalque({
                  position: "fixed",
                  inset: "0",
                  zIndex: "2147483200",
                  display: "flex",
                  pointerEvents: "none",
                })
              : null,
        })),
      ),
    [],
  );
  useCalque(coche?.layer ?? null);
  useEffect(() => {
    if (!coche) return;
    const t = setTimeout(() => setCoche(null), TENUE + 400);
    return () => clearTimeout(t);
  }, [coche]);
  // Verrouillé : rien par-dessus le verrou (fenêtre au-dessus de tout sur iPhone)
  if (!coche || verrouille) return null;
  return (
    <Portail layer={coche.layer}>
      <Coche key={coche.n} message={coche.message} />
    </Portail>
  );
}

function Coche({ message }: { message: string }) {
  const { colors } = useDesign();
  const reduce = useReduceMotion();
  const rond = useSharedValue(reduce ? 1 : 0);
  const trait = useSharedValue(reduce ? 1 : 0);
  const tout = useSharedValue(1);
  useEffect(() => {
    if (!reduce) {
      rond.value = withTiming(1, {
        duration: Motion.duration.fast,
        easing: ease,
      });
      trait.value = withDelay(
        120,
        withTiming(1, { duration: Motion.duration.fast, easing: ease }),
      );
    }
    tout.value = withDelay(TENUE, withTiming(0, { duration: 250 }));
  }, [reduce, rond, trait, tout]);
  const sRond = useAnimatedStyle(() => ({
    opacity: rond.value,
    transform: [{ scale: 0.25 + 0.75 * rond.value }],
  }));
  const sTrait = useAnimatedStyle(() => ({
    opacity: trait.value,
    transform: [{ scale: 0.25 + 0.75 * trait.value }],
  }));
  const sTexte = useAnimatedStyle(() => ({
    opacity: trait.value,
    transform: [{ translateY: 8 * (1 - trait.value) }],
  }));
  const sTout = useAnimatedStyle(() => ({ opacity: tout.value }));
  // Le fond arrive avec le rond (fondu + léger zoom)
  const sCarte = useAnimatedStyle(() => ({
    opacity: Math.min(1, rond.value * 1.5),
    transform: [{ scale: 0.9 + 0.1 * rond.value }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.centre, sTout]}
      accessibilityRole="alert"
      accessibilityLabel={message}
      testID="coche"
    >
      <Animated.View style={[styles.carte, sCarte]}>
        <Animated.View
          style={[styles.rond, { backgroundColor: colors.success }, sRond]}
        >
          <Animated.View style={sTrait}>
            <Icon name={Icons.check} size={44} color="#fff" />
          </Animated.View>
        </Animated.View>
        <Animated.Text style={[styles.texte, sTexte]}>{message}</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  carte: {
    alignItems: "center",
    gap: Spacing.three,
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.four,
    borderRadius: 28,
    backgroundColor: "rgba(20,24,32,0.88)",
    maxWidth: 300,
  },
  rond: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  texte: {
    color: "#fff",
    fontSize: Type.body,
    fontWeight: "700",
    textAlign: "center",
  },
});
