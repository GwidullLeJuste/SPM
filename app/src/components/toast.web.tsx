/** Web : message bref au-dessus de tout (même des fiches ouvertes), qui disparaît seul. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, Text, View } from "react-native";

import { Spacing, Type } from "@/constants/theme";
import { onToast } from "@/lib/toast";

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  useEffect(() => onToast((m) => setMessage(m)), []);
  useEffect(() => {
    if (!message) return;
    const el = document.createElement("div");
    Object.assign(el.style, {
      position: "fixed",
      left: "0",
      right: "0",
      bottom: "96px",
      zIndex: "2147483100",
      display: "flex",
      justifyContent: "center",
      pointerEvents: "none",
    });
    document.body.appendChild(el);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- calque créé dans la page web pour chaque message
    setLayer(el);
    const t = setTimeout(() => setMessage(null), 1800);
    return () => {
      clearTimeout(t);
      el.remove();
      setLayer(null);
    };
  }, [message]);
  if (!message || !layer) return null;
  return createPortal(
    <View style={styles.toast} testID="toast" accessibilityRole="alert">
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
