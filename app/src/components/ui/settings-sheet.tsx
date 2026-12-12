import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Icons } from '@/components/ui/icon';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Sheet } from '@/components/ui/sheet';
import { Spacing, Type } from '@/constants/theme';
import { useAppStyle, type AppStyle } from '@/hooks/use-app-style';
import { useDesign } from '@/hooks/use-design';

export type SettingsSheetProps = {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  /** Ex. « Administrateur » */
  roleLabel?: string;
  /** Affiche « Se déconnecter » si fourni */
  onSignOut?: () => void;
  /** Affiche « Mon planning sur mon téléphone » si fourni */
  onCalendar?: () => void;
};

const STYLE_OPTIONS = [
  { value: 'verre', label: 'Verre' },
  { value: 'classique', label: 'Classique' },
] as const satisfies readonly { value: AppStyle; label: string }[];

/** Feuille « Compte » ouverte depuis le bouton de compte de l'en-tête : style d'affichage, déconnexion. */
export function SettingsSheet({ visible, onClose, userName, userEmail, roleLabel, onSignOut, onCalendar }: SettingsSheetProps) {
  const { colors } = useDesign();
  const { style, setStyle } = useAppStyle();

  return (
    <Sheet visible={visible} onClose={onClose} title="Compte et affichage">
      {userName || userEmail ? (
        <View style={styles.user}>
          {userName ? <Text style={[styles.name, { color: colors.text }]}>{userName}</Text> : null}
          {userEmail ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{userEmail}</Text> : null}
          {roleLabel ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{roleLabel}</Text> : null}
        </View>
      ) : null}

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Style d&apos;affichage</Text>
        <SegmentedControl
          options={STYLE_OPTIONS}
          value={style}
          onChange={setStyle}
          accessibilityLabel="Style d'affichage"
          testID="style-switch"
        />
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Verre : surfaces translucides. Classique : surfaces pleines. Le mode clair ou sombre suit le
          réglage du téléphone ou de l&apos;ordinateur.
        </Text>
      </View>

      {onCalendar ? (
        <Button title="Mon planning sur mon téléphone" icon={Icons.calendar} variant="secondary" onPress={onCalendar} fullWidth />
      ) : null}

      {onSignOut ? (
        <Button title="Se déconnecter" icon={Icons.logout} variant="secondary" onPress={onSignOut} fullWidth />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  user: { gap: 2 },
  name: { fontSize: Type.body + 1, fontWeight: '700' },
  meta: { fontSize: Type.small, lineHeight: 20 },
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: '600' },
});
