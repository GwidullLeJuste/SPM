/**
 * Pastille ronde colorée (technicien, bailleur, état). En style verre : teinte douce (fond
 * léger, contour et contenu de la couleur) ; sinon fond plein, contenu blanc. Le contenu (texte, icône) reçoit la couleur à utiliser.
 */
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { teinteDouce } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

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
  const base = [
    styles.rond,
    { width: size, height: size, borderRadius: size / 2 },
  ];
  if (isGlass) {
    return (
      <View {...a11y} style={[base, teinteDouce(couleur, scheme), style]}>
        {children(couleur)}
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
