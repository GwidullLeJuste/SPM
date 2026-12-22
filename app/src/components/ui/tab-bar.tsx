import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";

import Animated, {
  Easing,
  FadeIn,
  ReduceMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  Layout,
  MinTouchSize,
  Motion,
  Radius,
  Spacing,
  Type,
} from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { usePop } from "@/hooks/use-pop";
import { useIsPaysage } from "@/hooks/use-layout-format";

export type TabItem = {
  key: string;
  label: string;
  icon: IconName;
  focused: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  /** Pastille rouge sur l'icône */
  dot?: boolean;
};

const pillIn = () =>
  FadeIn.duration(Motion.duration.fast)
    .easing(Easing.bezier(...Motion.bezier))
    .reduceMotion(ReduceMotion.System);

/** Icône d'onglet : petit pop quand l'onglet devient actif */
function IconeOnglet({
  focused,
  children,
}: {
  focused: boolean;
  children: ReactNode;
}) {
  const pop = usePop(focused ? "actif" : null, 0.6);
  return <Animated.View style={focused ? pop : null}>{children}</Animated.View>;
}

type TabBarProps = {
  items: TabItem[];
  /** Reçoit la place à réserver en bas des écrans (barre + marges + zone sûre) */
  onHeight?: (height: number) => void;
};

/**
 * Mobile : barre d'onglets flottante en bas (rayon 28, marges 12 px, ombre douce).
 * Onglet actif = pilule remplie accent doux ; icône au-dessus d'un libellé court.
 */
export function TabBar({ items, onHeight }: TabBarProps) {
  const { colors } = useDesign();
  const insets = useSafeAreaInsets();
  const paysage = useIsPaysage();
  // En paysage : barre plus basse (icône à côté du libellé) pour laisser la hauteur au contenu
  // Collée en bas de l'écran : seulement la zone sûre (barre d'accueil de l'iPhone)
  const bottom = paysage
    ? Math.max(insets.bottom, Spacing.one)
    : Math.max(insets.bottom, Spacing.two);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dock,
        {
          paddingBottom: bottom,
          paddingLeft: Math.max(insets.left, Layout.chromeMargin),
          paddingRight: Math.max(insets.right, Layout.chromeMargin),
        },
      ]}
      onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
    >
      <GlassSurface
        variant="bar"
        style={[styles.bar, paysage && styles.barPaysage]}
        accessibilityRole="tablist"
      >
        {items.map((item) => {
          const fg = item.focused ? colors.primary : colors.textSecondary;
          return (
            <PressableScale
              key={item.key}
              testID={item.testID}
              onPress={item.onPress}
              onLongPress={item.onLongPress}
              accessibilityRole="tab"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              accessibilityState={{ selected: item.focused }}
              style={({ hovered }) => [
                styles.tab,
                paysage && styles.tabPaysage,
                hovered &&
                  !item.focused && {
                    backgroundColor: colors.backgroundSelected,
                  },
              ]}
            >
              {item.focused ? (
                <Animated.View
                  entering={pillIn()}
                  style={[
                    StyleSheet.absoluteFill,
                    styles.pill,
                    { backgroundColor: colors.primarySoft },
                  ]}
                />
              ) : null}
              <IconeOnglet focused={item.focused}>
                <Icon name={item.icon} size={paysage ? 20 : 24} color={fg} />
                {item.dot ? (
                  <View
                    style={[styles.dot, { backgroundColor: colors.danger }]}
                  />
                ) : null}
              </IconeOnglet>
              <Text
                style={[
                  styles.label,
                  { color: fg },
                  // Libellé de plus de 8 lettres : 12 au lieu de 13, pour tenir à 5 onglets sur 390 px
                  item.label.length > 8 && styles.labelLong,
                  item.focused && styles.bold,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {item.label}
              </Text>
            </PressableScale>
          );
        })}
      </GlassSurface>
    </View>
  );
}

type SidebarProps = {
  items: TabItem[];
  /** Réduite aux icônes (web entre 700 et 1024 px) */
  compact?: boolean;
  /** Bas de la barre (ex. bouton compte) */
  footer?: ReactNode;
};

/** Ordinateur : barre latérale à gauche, onglets en lignes (icône + libellé), actif en pilule accent. */
export function Sidebar({ items, compact = false, footer }: SidebarProps) {
  const { colors } = useDesign();
  const safe = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.sideDock,
        { width: compact ? Layout.sidebarCompactWidth : Layout.sidebarWidth },
        // iPhone, iPad : sous l'heure et l'encoche
        (safe.top || safe.bottom || safe.left) > 0 && {
          paddingTop: safe.top,
          paddingBottom: safe.bottom,
          marginLeft: safe.left,
        },
      ]}
    >
      <GlassSurface variant="bar" radius={Radius.sheet} style={styles.side}>
        <View
          style={[styles.brand, compact && styles.brandCompact]}
          accessibilityRole="header"
        >
          <Image
            source={require("../../../assets/images/icon.png")}
            style={styles.logo}
            accessibilityLabel="SPM"
          />
          {compact ? null : (
            <Text style={[styles.brandText, { color: colors.text }]}>
              Bons de travaux
            </Text>
          )}
        </View>
        <View style={styles.sideList} accessibilityRole="tablist">
          {items.map((item) => {
            const fg = item.focused ? colors.primary : colors.text;
            return (
              <PressableScale
                key={item.key}
                testID={item.testID}
                onPress={item.onPress}
                pressedScale={0.98}
                accessibilityRole="tab"
                accessibilityLabel={item.accessibilityLabel ?? item.label}
                accessibilityState={{ selected: item.focused }}
                style={({ hovered }) => [
                  styles.sideRow,
                  compact && styles.sideRowCompact,
                  item.focused
                    ? { backgroundColor: colors.primarySoft }
                    : hovered
                      ? { backgroundColor: colors.backgroundSelected }
                      : null,
                ]}
              >
                <View>
                  <Icon
                    name={item.icon}
                    size={22}
                    color={item.focused ? colors.primary : colors.textSecondary}
                  />
                  {item.dot ? (
                    <View
                      style={[styles.dot, { backgroundColor: colors.danger }]}
                    />
                  ) : null}
                </View>
                {compact ? null : (
                  <Text
                    style={[
                      styles.sideLabel,
                      { color: fg },
                      item.focused && styles.bold,
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                )}
              </PressableScale>
            );
          })}
        </View>
        {footer ? (
          <View style={[styles.footer, { borderTopColor: colors.separator }]}>
            {footer}
          </View>
        ) : null}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  bar: {
    width: "100%",
    maxWidth: Layout.tabBarMaxWidth,
    flexDirection: "row",
    padding: 6,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: Layout.tabBarHeight - 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 6,
    paddingHorizontal: 0,
    borderRadius: Radius.tabBar - 6,
  },
  barPaysage: { padding: 4, maxWidth: 720 },
  tabPaysage: {
    flexDirection: "row",
    minHeight: 40,
    paddingVertical: 4,
    gap: 6,
  },
  pill: { borderRadius: Radius.tabBar - 6 },
  label: { fontSize: 13, fontWeight: "600", letterSpacing: -0.2 },
  labelLong: { fontSize: 12, letterSpacing: -0.3 },
  bold: { fontWeight: "700" },
  dot: {
    position: "absolute",
    top: -2,
    right: -4,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  sideDock: { padding: Layout.chromeMargin, paddingRight: 0 },
  side: { flex: 1, padding: Spacing.two, gap: Spacing.three },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.two,
  },
  brandCompact: { justifyContent: "center", paddingHorizontal: 0 },
  // Icône de l'appli (porte-clés)
  logo: { width: 44, height: 44, borderRadius: 12 },
  brandText: { fontSize: Type.section, fontWeight: "800", letterSpacing: -0.2 },
  sideList: { flex: 1, gap: 4 },
  sideRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: MinTouchSize,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  sideRowCompact: { justifyContent: "center", paddingHorizontal: 0 },
  sideLabel: { fontSize: Type.body, fontWeight: "500", flex: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
});
