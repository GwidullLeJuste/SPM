import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CardProps = PropsWithChildren<{
  /** Rend la carte pressable (rôle bouton) */
  onPress?: () => void;
  /** Libellé lu par VoiceOver / TalkBack si pressable */
  accessibilityLabel?: string;
  /** Liseré coloré à gauche (ex. 'danger' pour un bon en retard) */
  accent?: 'primary' | 'danger' | 'success' | 'warning';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

export function Card({ children, onPress, accessibilityLabel, accent, style, testID }: CardProps) {
  const theme = useTheme();
  const base = [
    styles.card,
    { backgroundColor: theme.card, borderColor: theme.border },
    accent && { borderLeftWidth: 6, borderLeftColor: theme[accent] },
  ];

  if (!onPress) {
    return (
      <View testID={testID} style={[base, style]}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { backgroundColor: theme.backgroundSelected }, style]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
