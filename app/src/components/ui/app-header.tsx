import type { ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/ui/glass-surface";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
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
  const { colors } = useDesign();
  const desktop = useLayoutFormat() !== "mobile";
  return (
    <Bubble safeTop={safeTop} style={style}>
      <View style={styles.row}>
        {left ??
          (onBack ? (
            <IconButton
              icon={Icons.back}
              accessibilityLabel="Retour"
              onPress={onBack}
            />
          ) : null)}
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
