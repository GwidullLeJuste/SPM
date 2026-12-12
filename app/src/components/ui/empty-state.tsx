import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icon, Icons, type IconName } from '@/components/ui/icon';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type EmptyStateProps = {
  title: string;
  message?: string;
  icon?: IconName;
  /** Bouton d'action optionnel */
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function EmptyState({ title, message, icon = Icons.empty, actionLabel, onAction, style }: EmptyStateProps) {
  const theme = useTheme();
  return (
    <View style={[styles.container, style]} accessibilityRole="summary">
      <Icon name={icon} size={48} color={theme.textSecondary} />
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {message ? <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text> : null}
      {actionLabel && onAction ? <Button title={actionLabel} onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', padding: Spacing.five, gap: Spacing.two },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 16, textAlign: 'center' },
  action: { marginTop: Spacing.three },
});
