import { createContext } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useDesign } from "@/hooks/use-design";

export type AppBackgroundProps = { style?: StyleProp<ViewStyle> };

/**
 * Fond d'écran : uni sans verre ; avec l'effet verre, taches de couleur de l'accent
 * que le verre floute
 * (pas de texture, pas d'image). Placé en arrière-plan par <Screen>.
 */
export function AppBackground({ style }: AppBackgroundProps) {
  const { isGlass, colors, scheme } = useDesign();
  // Taches plus marquées en bas et à droite (sous les cartes) qu'en haut à gauche
  // (sous le titre et la date, qui doivent rester lisibles)
  const [haut, moyen, fort] =
    scheme === "dark" ? [0.3, 0.22, 0.38] : [0.2, 0.32, 0.45];
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.background },
        isGlass && {
          // Fond d'écran coloré : sans lui, le verre n'aurait rien à flouter
          backgroundImage:
            `radial-gradient(circle at 0% 0%, ${alpha(colors.primary, haut)} 0%, transparent 52%), ` +
            `radial-gradient(circle at 100% 30%, ${alpha(colors.primary, moyen)} 0%, transparent 46%), ` +
            `radial-gradient(circle at 15% 70%, ${colors.bgTint2} 0%, transparent 42%), ` +
            `radial-gradient(circle at 90% 100%, ${alpha(colors.primary, fort)} 0%, transparent 50%), ` +
            `linear-gradient(180deg, ${colors.bgTint1} 0%, transparent 60%)`,
        },
        style,
      ]}
    />
  );
}

/**
 * Vrai quand un parent (ex. la mise en page ordinateur des onglets) dessine déjà le fond :
 * <Screen> ne le redessine pas, pour un dégradé continu derrière la barre latérale.
 */
export const BackgroundProvidedContext = createContext(false);

/** « #1F3A93 » + 0.4 → « rgba(31, 58, 147, 0.4) » (couleur d'accent du thème) */
function alpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
