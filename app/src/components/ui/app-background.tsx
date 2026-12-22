import { Image } from "expo-image";
import { createContext } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useAppStyle } from "@/hooks/use-app-style";
import { useDesign } from "@/hooks/use-design";

type AppBackgroundProps = { style?: StyleProp<ViewStyle> };

const SOLEIL = {
  light: require("../../../assets/images/fonds/fond-jour.jpg"),
  dark: require("../../../assets/images/fonds/fond-soir.jpg"),
};

const DEGRADE = {
  light: "linear-gradient(180deg, #FAFAFB 0%, #ECECEF 55%, #DEDEE3 100%)",
  dark: "linear-gradient(180deg, #2C2C31 0%, #151518 55%, #060607 100%)",
};

/** Fond d'écran choisi dans les Paramètres, placé en arrière-plan par <Screen>. */
export function AppBackground({ style }: AppBackgroundProps) {
  const { colors, scheme } = useDesign();
  const { fondEcran, photo, flouPhoto } = useAppStyle();
  const image =
    fondEcran === "photo" && photo
      ? { uri: photo }
      : fondEcran === "soleil"
        ? SOLEIL[scheme]
        : null;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.background },
        fondEcran === "degrade" && { backgroundImage: DEGRADE[scheme] },
        style,
      ]}
    >
      {image ? (
        <Image
          source={image}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={fondEcran === "photo" && flouPhoto ? 30 : 0}
          // la photo n'est pas recopiée dans le cache disque d'expo-image (effacée avec le compte)
          cachePolicy={fondEcran === "photo" ? "memory" : "disk"}
          accessibilityElementsHidden
        />
      ) : null}
    </View>
  );
}

/**
 * Vrai quand un parent (ex. la mise en page ordinateur des onglets) dessine déjà le fond :
 * <Screen> ne le redessine pas, pour un dégradé continu derrière la barre latérale.
 */
export const BackgroundProvidedContext = createContext(false);
