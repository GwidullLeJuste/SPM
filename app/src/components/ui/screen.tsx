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

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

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

/** Conteneur de page : fond du thème, largeur max, défilement, clavier. */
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
  const theme = useTheme();
  const inner = [styles.content, padded && styles.padded, contentStyle];

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={inner}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, inner]}>{children}</View>
  );

  return (
    <SafeAreaView testID={testID} edges={edges} style={[styles.flex, { backgroundColor: theme.background }]}>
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
  padded: { padding: Spacing.three, paddingBottom: Spacing.five },
});
