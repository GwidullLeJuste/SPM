import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { MinTouchSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** Affiche un indicateur et désactive le bouton */
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** 'large' (défaut, 56 px) ou 'medium' (MinTouchSize) */
  size?: 'large' | 'medium';
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: ReactNode;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  size = 'large',
  fullWidth = false,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;

  const palette = {
    primary: { bg: theme.primary, pressed: theme.primaryPressed, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: theme.primarySoft, pressed: theme.backgroundSelected, fg: theme.primary, border: theme.primary },
    danger: { bg: theme.danger, pressed: theme.danger, fg: '#ffffff', border: theme.danger },
    ghost: { bg: 'transparent', pressed: theme.backgroundElement, fg: theme.primary, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size === 'large' ? 56 : MinTouchSize,
          backgroundColor: pressed ? palette.pressed : palette.bg,
          borderColor: palette.border,
          opacity: inactive && !loading ? 0.5 : pressed && variant === 'danger' ? 0.85 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={palette.fg} />
        ) : (
          icon && <Icon name={icon} size={22} color={palette.fg} />
        )}
        <Text style={[styles.label, { color: palette.fg }]} numberOfLines={2}>
          {title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.medium,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullWidth: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  label: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
});
