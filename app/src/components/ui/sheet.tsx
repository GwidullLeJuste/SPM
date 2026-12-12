import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/ui/glass-surface';
import { IconButton } from '@/components/ui/icon-button';
import { Icons } from '@/components/ui/icon';
import { Layout, Motion, Spacing, Type } from '@/constants/theme';
import { useDesign } from '@/hooks/use-design';
import { useIsDesktop } from '@/hooks/use-layout-format';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
};

/**
 * Feuille modale : en bas de l'écran sur mobile, centrée sur ordinateur.
 * Voile assombri (flouté en Verre), surface verre / opaque, bouton Fermer. Échap ferme (web).
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const { colors } = useDesign();
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktop();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, desktop ? styles.center : styles.bottom]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
        />
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : FadeInDown.duration(Motion.duration.slow)
            .easing(Easing.bezier(...Motion.bezier))
            .withInitialValues({ opacity: 0, transform: [{ translateY: 40 }] })
            .reduceMotion(ReduceMotion.System)}
          style={[
            styles.wrap,
            { marginBottom: desktop ? 0 : Math.max(insets.bottom, Layout.chromeMargin) },
          ]}>
          <GlassSurface variant="sheet" style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.head}>
              <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header" numberOfLines={1}>
                {title ?? ''}
              </Text>
              <IconButton icon={Icons.close} accessibilityLabel="Fermer" onPress={onClose} size={40} />
            </View>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.body} bounces={false}>
              {children}
            </ScrollView>
          </GlassSurface>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: Layout.chromeMargin },
  bottom: { justifyContent: 'flex-end' },
  center: { justifyContent: 'center', alignItems: 'center' },
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', maxHeight: '90%' },
  // flexShrink + minHeight 0 : la feuille ne dépasse pas 90 % de l'écran et son contenu défile
  sheet: { paddingTop: Spacing.three, paddingBottom: Spacing.three, flexShrink: 1, minHeight: 0 },
  scroll: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.four, paddingRight: Spacing.three, gap: Spacing.two },
  title: { flex: 1, fontSize: Type.section, fontWeight: '700' },
  body: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three, gap: Spacing.three },
});
