import { CouvercleVerrou } from "@/components/verrou";
import type { ReactNode } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { webStyles } from "@/components/ui/appear";
import { GlassSurface } from "@/components/ui/glass-surface";
import { BoutonRetour } from "@/components/ui/app-header";
import { Layout, Motion, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Ordinateur : grand panneau (listes à lire). Sur téléphone, toutes les fenêtres sont en plein écran. */
  plein?: boolean;
  /** Reste en place au-dessus du contenu qui défile (zone que l'on déplace au doigt) */
  fixe?: ReactNode;
};

/**
 * Feuille modale : en bas de l'écran sur mobile, centrée sur ordinateur.
 * Voile assombri (flouté en Verre), surface verre / opaque, « Retour » à gauche. Échap ferme (web).
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  plein: pleinDemande,
  fixe,
}: SheetProps) {
  const { colors } = useDesign();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const desktop = useIsDesktop();
  // Téléphone : toujours plein écran (plus lisible) ; ordinateur : grand panneau seulement si demandé
  const plein = !desktop || pleinDemande === true;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={[
          styles.root,
          desktop || plein ? styles.center : styles.bottom,
          plein && !desktop && styles.rootPlein,
        ]}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
        />
        <Animated.View
          entering={
            Platform.OS === "web"
              ? undefined
              : FadeInDown.duration(Motion.duration.slow)
                  .easing(Easing.bezier(...Motion.bezier))
                  .withInitialValues({
                    opacity: 0,
                    transform: [{ translateY: 40 }],
                  })
                  .reduceMotion(ReduceMotion.System)
          }
          style={[
            // Web : la feuille monte en CSS (Reanimated fausse la mise en page sur le web)
            Platform.OS === "web" && !reduce ? webStyles.sheetIn : null,
            plein
              ? [
                  styles.wrap,
                  desktop ? styles.wrapPleinLarge : styles.wrapPlein,
                ]
              : [
                  styles.wrap,
                  {
                    marginBottom: desktop
                      ? 0
                      : Math.max(insets.bottom, Layout.chromeMargin),
                  },
                ],
          ]}
        >
          <GlassSurface
            variant="sheet"
            radius={plein && !desktop ? 0 : undefined}
            style={[
              styles.sheet,
              plein && styles.sheetPlein,
              plein &&
                !desktop && {
                  paddingTop: insets.top + Spacing.two,
                  paddingBottom: insets.bottom + Spacing.two,
                  paddingLeft: insets.left,
                  paddingRight: insets.right,
                  backgroundColor: colors.background,
                },
            ]}
            accessibilityViewIsModal
          >
            {/* « Retour » à gauche, comme les pages (même bouton partout dans l'appli) */}
            <View style={styles.head}>
              <BoutonRetour onPress={onClose} testID="sheet-retour" />
              <Text
                style={[styles.title, { color: colors.text }]}
                accessibilityRole="header"
                numberOfLines={1}
              >
                {title ?? ""}
              </Text>
            </View>
            {fixe}
            <ScrollView
              style={[styles.scroll, plein && styles.scrollPlein]}
              contentContainerStyle={styles.body}
              bounces={false}
            >
              {children}
            </ScrollView>
          </GlassSurface>
        </Animated.View>
      </View>
      <CouvercleVerrou />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Layout.chromeMargin },
  bottom: { justifyContent: "flex-end" },
  center: { justifyContent: "center", alignItems: "center" },
  wrap: { width: "100%", maxWidth: 520, alignSelf: "center", maxHeight: "90%" },
  // flexShrink + minHeight 0 : la feuille ne dépasse pas 90 % de l'écran et son contenu défile
  sheet: {
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    flexShrink: 1,
    minHeight: 0,
  },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  rootPlein: { paddingHorizontal: 0 },
  wrapPlein: { maxWidth: "100%", maxHeight: "100%", height: "100%" },
  wrapPleinLarge: { maxWidth: 960, height: "92%", maxHeight: "92%" },
  sheetPlein: { flex: 1 },
  scrollPlein: { flexGrow: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  title: { flex: 1, fontSize: Type.section, fontWeight: "700" },
  body: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
});
