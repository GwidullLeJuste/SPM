import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type BadgeTone = 'neutral' | 'primary' | 'danger' | 'success' | 'warning';

export type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
};

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const theme = useTheme();
  const colors = {
    neutral: { bg: theme.backgroundSelected, fg: theme.text },
    primary: { bg: theme.primarySoft, fg: theme.primary },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    success: { bg: theme.successSoft, fg: theme.success },
    warning: { bg: theme.warningSoft, fg: theme.warning },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }, style]} accessible accessibilityLabel={label}>
      <Text style={[styles.text, { color: colors.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.one,
  },
  text: { fontSize: 14, fontWeight: '700' },
});
