import type { PropsWithChildren, ReactElement } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { AppBackground } from '@/components/ui/app-background';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useChromeInsets } from '@/hooks/use-chrome-insets';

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
}>;

/**
 * Conteneur de page : fond du style d'affichage (dégradé doux en Verre, uni en Classique),
 * largeur max, défilement, clavier. Réserve automatiquement la place de la bulle d'en-tête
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
}: ScreenProps) {
  const chrome = useChromeInsets();
  const inner = [
    styles.content,
    padded && styles.padded,
    { paddingTop: chrome.top + (padded ? Spacing.three : 0), paddingBottom: chrome.bottom + (padded ? Spacing.five : 0) },
    contentStyle,
  ];

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={inner}
      keyboardShouldPersistTaps="handled"
      scrollIndicatorInsets={{ top: chrome.top, bottom: chrome.bottom }}
      refreshControl={refreshControl}
      progressViewOffset={chrome.top}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, inner]}>{children}</View>
  );

  return (
    <SafeAreaView testID={testID} edges={edges} style={styles.flex}>
      <AppBackground />
      {keyboardAvoiding ? (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  padded: { paddingHorizontal: Spacing.three },
});
