/**
 * Pastille ronde colorée (technicien, bailleur, état). En style verre : verre teinté de la
 * couleur ; sinon fond plein. Le contenu (texte, icône) reçoit la couleur à utiliser.
 */
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { avecAlpha } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

// TEMPORAIRE (captures des variantes) : à retirer une fois la variante choisie
const TEINTE = (): string =>
  (globalThis as { __TEINTE?: string }).__TEINTE ?? "verre";

export function Pastille({
  couleur,
  size,
  children,
  style,
  ...a11y
}: {
  couleur: string;
  size: number;
  children: (fg: string) => ReactNode;
  style?: StyleProp<ViewStyle>;
  accessible?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { isGlass, scheme } = useDesign();
  const verre = useSurface({
    variant: "control",
    radius: size / 2,
    teinte: couleur,
  });
  const base = [
    styles.rond,
    { width: size, height: size, borderRadius: size / 2 },
  ];
  if (isGlass && TEINTE() === "douce") {
    return (
      <View
        {...a11y}
        style={[
          base,
          {
            backgroundColor: avecAlpha(couleur, scheme === "dark" ? 0.24 : 0.16),
            borderWidth: 1,
            borderColor: avecAlpha(couleur, 0.55),
          },
          style,
        ]}
      >
        {children(couleur)}
      </View>
    );
  }
  if (isGlass) {
    return (
      <View {...a11y} style={[base, verre.style, style]}>
        {verre.layers}
        {children("#FFFFFF")}
      </View>
    );
  }
  return (
    <View {...a11y} style={[base, { backgroundColor: couleur }, style]}>
      {children("#FFFFFF")}
    </View>
  );
}

const styles = StyleSheet.create({
  rond: { alignItems: "center", justifyContent: "center" },
});
