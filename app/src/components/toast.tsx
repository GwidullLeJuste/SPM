/**
 * Téléphone : message bref qui s'efface seul (« Brouillon enregistré »).
 * Android : celui du système (lib/toast). iPhone : bulle en bas de l'écran, au-dessus des
 * fenêtres ouvertes, au lieu d'une alerte qu'il fallait fermer avec « OK ».
 */
import { useVerrouille } from "@/components/verrou";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  ReduceMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Portail } from "@/components/portail";
import { Motion, Spacing, Type } from "@/constants/theme";
import { onToast } from "@/lib/toast";

export function ToastHost() {
  const verrouille = useVerrouille();
  const [toast, setToast] = useState<{ message: string; n: number } | null>(
    null,
  );
  const insets = useSafeAreaInsets();
  useEffect(
    () =>
      Platform.OS === "ios"
        ? onToast((message) =>
            setToast((t) => ({ message, n: (t?.n ?? 0) + 1 })),
          )
        : undefined,
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  // Verrouillé : rien par-dessus le verrou (fenêtre au-dessus de tout sur iPhone)
  if (!toast || verrouille) return null;
  return (
    <Portail layer={null}>
      <View
        pointerEvents="none"
        style={[styles.calque, { bottom: insets.bottom + 96 }]}
      >
        <Animated.View
          key={toast.n}
          entering={FadeInDown.duration(Motion.duration.fast)
            .easing(Easing.bezier(...Motion.bezier))
            .reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(150).reduceMotion(ReduceMotion.System)}
          style={styles.toast}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID="toast"
        >
          <Text style={styles.text}>{toast.message}</Text>
        </Animated.View>
      </View>
    </Portail>
  );
}

const styles = StyleSheet.create({
  calque: {
    position: "absolute",
    left: Spacing.three,
    right: Spacing.three,
    alignItems: "center",
  },
  toast: {
    backgroundColor: "rgba(20,24,32,0.92)",
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    maxWidth: 360,
  },
  text: {
    color: "#fff",
    fontSize: Type.body,
    fontWeight: "600",
    textAlign: "center",
  },
});
