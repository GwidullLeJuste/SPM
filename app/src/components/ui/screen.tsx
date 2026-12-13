import {
  use,
  type PropsWithChildren,
  type ReactElement,
  type Ref,
} from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
  type Edge,
} from "react-native-safe-area-context";

import {
  AppBackground,
  BackgroundProvidedContext,
} from "@/components/ui/app-background";
import { Layout, MaxContentWidth, Spacing } from "@/constants/theme";
import { useChromeInsets } from "@/hooks/use-chrome-insets";
import { useIsDesktop, useIsPaysage } from "@/hooks/use-layout-format";

export type ScreenProps = PropsWithChildren<{
  /** Contenu défilant (défaut true). Mettre false pour une FlatList / SectionList enfant. */
  scroll?: boolean;
  /** Bords protégés (défaut : aucun, car l'en-tête et la barre d'onglets gèrent déjà la zone sûre) */
  edges?: Edge[];
  /** Décale le contenu au-dessus du clavier (formulaires) */
  keyboardAvoiding?: boolean;
  /** Pull-to-refresh : <RefreshControl ... /> */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Padding interne (défaut true) */
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** false : défilement bloqué (pendant une signature) */
  scrollEnabled?: boolean;
  /** Référence du ScrollView (pour remonter en haut de page) */
  scrollRef?: Ref<ScrollViewInstance>;
}>;

/**
 * Conteneur de page : fond du style d'affichage (dégradé doux avec l'effet verre, uni sinon),
 * largeur max (800 px sur mobile, 1100 px sur ordinateur), défilement, clavier. Réserve automatiquement la place de la bulle d'en-tête
 * flottante (en haut) et de la barre d'onglets flottante (en bas) : le contenu défile dessous.
 */
export function Screen({
  children,
  scroll = true,
  edges = [],
  keyboardAvoiding = false,
  refreshControl,
  padded = true,
  contentStyle,
  testID,
  scrollEnabled = true,
  scrollRef,
}: ScreenProps) {
  const chrome = useChromeInsets();
  const desktop = useIsDesktop();
  const paysage = useIsPaysage();
  const safe = useSafeAreaInsets();
  const backgroundProvided = use(BackgroundProvidedContext);
  const inner = [
    styles.content,
    padded && styles.padded,
    desktop && {
      maxWidth: Layout.desktopMaxWidth,
      paddingHorizontal: padded ? Spacing.four : 0,
    },
    {
      paddingTop: chrome.top + (padded ? Spacing.three : 0),
      paddingBottom: chrome.bottom + (padded ? Spacing.five : 0),
    },
    // Téléphone en paysage : contenu plus large, à l'écart de l'encoche
    paysage && {
      maxWidth: 1100,
      paddingLeft: Math.max(safe.left, padded ? Spacing.three : 0),
      paddingRight: Math.max(safe.right, padded ? Spacing.three : 0),
    },
    contentStyle,
  ];

  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={inner}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={scrollEnabled}
      scrollIndicatorInsets={{ top: chrome.top, bottom: chrome.bottom }}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, inner]}>{children}</View>
  );

  return (
    <SafeAreaView testID={testID} edges={edges} style={styles.flex}>
      {backgroundProvided ? null : <AppBackground />}
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    gap: Spacing.three,
  },
  padded: { paddingHorizontal: Spacing.three },
});
