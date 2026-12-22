import { useNavigation } from "expo-router";
import type { BottomTabNavigationProp } from "expo-router/js-tabs";
import {
  Children,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useRef,
  type PropsWithChildren,
  type ReactElement,
  type Ref,
} from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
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

import { Appear, CASCADE_ATTR } from "@/components/ui/appear";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  AppBackground,
  BackgroundProvidedContext,
} from "@/components/ui/app-background";
import { Layout, MaxContentWidth, Spacing } from "@/constants/theme";
import { useChromeInsets } from "@/hooks/use-chrome-insets";
import { useIsDesktop, useIsPaysage } from "@/hooks/use-layout-format";

/**
 * Téléphone : blocs qui apparaissent en cascade à l'ouverture d'une page. Seulement ceux qui
 * s'affichent toujours : un composant qui peut ne rien afficher (fenêtre, titre d'en-tête…)
 * laisserait, une fois enveloppé, un espace vide dans la page.
 */
const TOUJOURS_VISIBLES = new Set<unknown>([
  Card,
  ListGroup,
  SectionRepliable,
  SectionTitle,
  SegmentedControl,
  SearchField,
  EmptyState,
  Button,
  View,
  Text,
]);

function enCascade(children: PropsWithChildren["children"]) {
  let n = 0;
  return Children.map(children, (enfant) =>
    isValidElement(enfant) && TOUJOURS_VISIBLES.has(enfant.type) ? (
      <Appear index={n++}>{enfant}</Appear>
    ) : (
      enfant
    ),
  );
}

/** Donne aussi le ScrollView à la référence passée par l'écran */
function transmettreRef<T>(ref: Ref<T> | undefined, el: T | null) {
  if (typeof ref === "function") ref(el);
  else if (ref) ref.current = el;
}

type ScreenProps = PropsWithChildren<{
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
 * Dans un onglet, la page s'ouvre toujours en haut quand on touche l'onglet (au lieu de
 * reprendre là où on l'avait laissée) ; retoucher l'onglet déjà ouvert remonte en haut.
 * Sur le web, les blocs de la page apparaissent en cascade à l'ouverture.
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
  const { width } = useWindowDimensions();
  const backgroundProvided = use(BackgroundProvidedContext);
  const pageRef = useRef<ScrollViewInstance | null>(null);
  const setRef = useCallback(
    (el: ScrollViewInstance | null) => {
      pageRef.current = el;
      transmettreRef(scrollRef, el);
    },
    [scrollRef],
  );
  // « tabPress » n'arrive qu'aux écrans d'onglets (Suivi, Ma journée, Agenda, Documents)
  const navigation =
    useNavigation<
      BottomTabNavigationProp<Record<string, object | undefined>>
    >();
  useEffect(
    () =>
      navigation.addListener("tabPress", () => {
        pageRef.current?.scrollTo({ y: 0, animated: navigation.isFocused() });
      }),
    [navigation],
  );
  const inner = [
    styles.content,
    padded && styles.padded,
    desktop && {
      maxWidth: Layout.desktopMaxWidth,
      // Fenêtre étroite (iPhone Duo ouvert) : marges serrées pour laisser la place aux volets
      paddingHorizontal: padded
        ? width < 900
          ? Spacing.two
          : Spacing.four
        : 0,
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
      // Web : les blocs de la page apparaissent en cascade (règle CSS, voir appear.tsx)
      {...({ dataSet: { [CASCADE_ATTR]: "1" } } as object)}
      ref={setRef}
      contentContainerStyle={inner}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={scrollEnabled}
      scrollIndicatorInsets={{ top: chrome.top, bottom: chrome.bottom }}
      refreshControl={refreshControl}
    >
      {Platform.OS === "web" ? children : enCascade(children)}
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
