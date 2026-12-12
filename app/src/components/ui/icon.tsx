import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Nom d'icône multiplateforme : SF Symbol (iOS) + Material Symbol (Android / web). */
export type IconName = Extract<SymbolViewProps['name'], object>;

/** Icônes courantes de l'app, prêtes à l'emploi : <Icon name={Icons.add} /> */
export const Icons = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  documents: { ios: 'doc.text.fill', android: 'description', web: 'description' },
  admin: { ios: 'person.badge.key.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  empty: { ios: 'tray', android: 'inbox', web: 'inbox' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'error', web: 'error' },
  success: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
  lock: { ios: 'lock', android: 'lock', web: 'lock' },
  directory: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
} as const satisfies Record<string, IconName>;

export type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

export function Icon({ name, size = 24, color, style }: IconProps) {
  const theme = useTheme();
  return <SymbolView name={name} size={size} tintColor={color ?? theme.text} style={[{ width: size, height: size }, style]} />;
}
