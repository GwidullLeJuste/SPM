import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/ui/glass-surface";
import { IconButton } from "@/components/ui/icon-button";
import { Icon, Icons } from "@/components/ui/icon";
import { Layout, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useLayoutFormat } from "@/hooks/use-layout-format";

export type BubbleProps = {
  children: ReactNode;
  /** Ajoute la zone sûre du haut (encoche) au-dessus de la bulle (défaut true) */
  safeTop?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Bulle flottante arrondie (rayon 22) posée en haut de l'écran, à 12 px des bords.
 * Sur ordinateur : en-tête de page aligné sur la colonne de contenu (max 1100 px).
 */
export function Bubble({ children, safeTop = true, style }: BubbleProps) {
  const insets = useSafeAreaInsets();
  const format = useLayoutFormat();
  const desktop = format !== "mobile";
  const { isIos, colors } = useDesign();
  if (isIos && !desktop)
    // iOS : barre de navigation pleine largeur, floutée, filet fin en bas
    return (
      <GlassSurface
        variant="bar"
        radius={0}
        flat
        style={[
          styles.barIos,
          {
            paddingTop: (safeTop ? insets.top : 0) + Spacing.one,
            paddingLeft: Math.max(insets.left, Spacing.three),
            paddingRight: Math.max(insets.right, Spacing.three),
            borderBottomColor: colors.separator,
          },
          style,
        ]}
      >
        {children}
      </GlassSurface>
    );
  return (
    <View
      pointerEvents="box-none"
      style={{
        paddingTop:
          (safeTop ? insets.top : 0) + (desktop ? Spacing.three : Spacing.two),
        paddingLeft:
          Math.max(insets.left, Layout.chromeMargin) +
          (desktop ? Spacing.two : 0),
        paddingRight:
          Math.max(insets.right, Layout.chromeMargin) +
          (desktop ? Spacing.two : 0),
        paddingBottom: Spacing.one,
      }}
    >
      <GlassSurface
        variant="bubble"
        style={[
          styles.bubble,
          {
            maxWidth: desktop ? Layout.desktopMaxWidth : Layout.bubbleMaxWidth,
          },
          desktop && styles.bubbleDesktop,
          style,
        ]}
      >
        {children}
      </GlassSurface>
    </View>
  );
}

/**
 * Bouton « Retour » de toute l'appli (pages, fenêtres qui montent du bas, aperçus) :
 * « ‹ Retour » sur iPhone, flèche ronde ailleurs. Toujours à gauche (choix de Ludwig 17/12).
 */
export function BoutonRetour({
  onPress,
  testID,
}: {
  onPress: () => void;
  testID?: string;
}) {
  const { colors, isIos } = useDesign();
  const desktop = useLayoutFormat() !== "mobile";
  if (isIos && !desktop)
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Retour"
        hitSlop={10}
        style={styles.backIos}
        testID={testID}
      >
        <Icon name={Icons.chevronLeft} size={22} color={colors.primary} />
        <Text style={[styles.backLabelIos, { color: colors.primary }]}>
          Retour
        </Text>
      </Pressable>
    );
  return (
    <IconButton
      icon={Icons.back}
      accessibilityLabel="Retour"
      onPress={onPress}
      testID={testID}
    />
  );
}

export type AppHeaderProps = {
  title: string;
  /** Petite ligne sous le titre (ex. date, nombre de résultats) */
  subtitle?: string;
  /** Affiche un bouton Retour rond à gauche */
  onBack?: () => void;
  /** Élément libre à gauche (remplace le bouton Retour) */
  left?: ReactNode;
  /** Boutons ronds à droite (<IconButton />) */
  right?: ReactNode;
  /** Ligne sous le titre, dans la bulle (ex. <SearchField />, rangée de <Chip />) */
  bottom?: ReactNode;
  safeTop?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** En-tête d'écran : bulle flottante avec titre et boutons ronds de 44 px. */
export function AppHeader({
  title,
  subtitle,
  onBack,
  left,
  right,
  bottom,
  safeTop = true,
  style,
}: AppHeaderProps) {
  const { colors, isIos } = useDesign();
  const desktop = useLayoutFormat() !== "mobile";
  if (isIos && !desktop) {
    const retour = left ?? (onBack ? <BoutonRetour onPress={onBack} /> : null);
    return (
      <Bubble safeTop={safeTop} style={style}>
        {retour ? (
          // Écran secondaire : Retour à gauche, titre centré (17 pt)
          <View style={styles.rowIos}>
            <View style={styles.sideIos}>{retour}</View>
            <Text
              style={[styles.titleIos, { color: colors.text }]}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {title}
            </Text>
            <View style={[styles.sideIos, styles.sideRightIos]}>{right}</View>
          </View>
        ) : (
          // Onglet : grand titre à gauche
          <View style={styles.rowIos}>
            <View style={styles.titles}>
              <Text
                style={[styles.largeTitleIos, { color: colors.text }]}
                numberOfLines={1}
                accessibilityRole="header"
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  style={[styles.subtitle, { color: colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right ? <View style={styles.right}>{right}</View> : null}
          </View>
        )}
        {bottom ? <View style={styles.bottomIos}>{bottom}</View> : null}
      </Bubble>
    );
  }
  return (
    <Bubble safeTop={safeTop} style={style}>
      <View style={styles.row}>
        {left ?? (onBack ? <BoutonRetour onPress={onBack} /> : null)}
        <View style={[styles.titles, !left && !onBack && styles.titlesAlone]}>
          <Text
            style={[
              styles.title,
              { color: colors.text },
              desktop && styles.titleDesktop,
            ]}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {bottom ? <View style={styles.bottom}>{bottom}</View> : null}
    </Bubble>
  );
}

const styles = StyleSheet.create({
  barIos: {
    width: "100%",
    paddingBottom: Spacing.two,
    gap: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIos: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: Layout.headerButton,
  },
  sideIos: { flex: 1, flexDirection: "row", alignItems: "center" },
  sideRightIos: { justifyContent: "flex-end", gap: Spacing.two },
  backIos: { flexDirection: "row", alignItems: "center", marginLeft: -6 },
  backLabelIos: { fontSize: 17 },
  titleIos: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
    maxWidth: "55%",
  },
  largeTitleIos: {
    fontSize: Type.largeTitle,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  bottomIos: { gap: Spacing.two },
  bubble: {
    width: "100%",
    alignSelf: "center",
    padding: Spacing.two,
    gap: Spacing.two,
  },
  bubbleDesktop: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: Layout.headerButton,
  },
  titles: { flex: 1, minWidth: 0 },
  titlesAlone: { paddingLeft: Spacing.two },
  title: { fontSize: Type.header, fontWeight: "700", letterSpacing: -0.2 },
  titleDesktop: { fontSize: Type.title },
  subtitle: { fontSize: Type.small },
  right: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  bottom: { gap: Spacing.two },
});
