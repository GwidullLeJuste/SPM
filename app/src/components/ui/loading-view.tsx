import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type LoadingViewProps = {
  /** Texte sous l'indicateur (défaut « Chargement… ») */
  message?: string;
};

/** Indicateur de chargement plein écran. */
export function LoadingView({ message = 'Chargement…' }: LoadingViewProps) {
  const theme = useTheme();
  return (
    <View
      style={[styles.container, { backgroundColor: theme.background }]}
      accessibilityRole="progressbar"
      accessibilityLabel={message}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.text, { color: theme.textSecondary }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  text: { fontSize: 16 },
});
