import { createContext } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useDesign } from "@/hooks/use-design";

export type AppBackgroundProps = { style?: StyleProp<ViewStyle> };

/**
 * Fond d'écran : uni sans verre ; avec l'effet verre, dégradés radiaux doux aux couleurs de l'accent
 * (pas de texture, pas d'image). Placé en arrière-plan par <Screen>.
 */
export function AppBackground({ style }: AppBackgroundProps) {
  const { isGlass, colors } = useDesign();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.background },
        isGlass && {
          backgroundImage:
            `radial-gradient(circle at 8% 4%, ${colors.bgTint1} 0%, transparent 55%), ` +
            `radial-gradient(circle at 100% 48%, ${colors.bgTint2} 0%, transparent 50%), ` +
            `radial-gradient(circle at 20% 100%, ${colors.bgTint2} 0%, transparent 45%)`,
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
