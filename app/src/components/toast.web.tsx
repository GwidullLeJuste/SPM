/** Web : message bref au-dessus de tout (même des fiches ouvertes), qui disparaît seul. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, Text, View } from "react-native";

import { appearWebStyle } from "@/components/ui/appear";
import { Spacing, Type } from "@/constants/theme";
import { nouveauCalque, useCalque } from "@/hooks/use-calque";
import { useReduceMotion } from "@/hooks/use-reduce-motion";
import { onToast } from "@/lib/toast";

export function ToastHost() {
  const reduce = useReduceMotion();
  const [toast, setToast] = useState<{
    message: string;
    layer: HTMLElement;
  } | null>(null);
  useEffect(
    () =>
      onToast((m) =>
        setToast((t) =>
          t?.message === m
            ? t
            : {
                message: m,
                layer: nouveauCalque({
                  position: "fixed",
                  left: "0",
                  right: "0",
                  bottom: "96px",
                  zIndex: "2147483100",
                  display: "flex",
                  justifyContent: "center",
                  pointerEvents: "none",
                }),
              },
        ),
      ),
    [],
  );
  useCalque(toast?.layer ?? null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  const { message, layer } = toast;
  return createPortal(
    <View
      // Monte en fondu ; la clé relance l'animation pour chaque nouveau message
      key={message}
      style={[styles.toast, appearWebStyle(0, reduce)]}
      testID="toast"
      accessibilityRole="alert"
    >
      <Text style={styles.text}>{message}</Text>
    </View>,
    layer,
  );
}

const styles = StyleSheet.create({
  toast: {
    backgroundColor: "rgba(20,24,32,0.92)",
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  text: { color: "#fff", fontSize: Type.body, fontWeight: "600" },
});
