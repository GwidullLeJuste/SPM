import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Appear } from "@/components/ui/appear";
import { Button } from "@/components/ui/button";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type EmptyStateProps = {
  title: string;
  message?: string;
  icon?: IconName;
  /** Bouton d'action optionnel */
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** État vide : pastille ronde avec icône au trait, titre, message, action. */
export function EmptyState({
  title,
  message,
  icon = Icons.empty,
  actionLabel,
  onAction,
  style,
}: EmptyStateProps) {
  const { colors } = useDesign();
  return (
    <View style={[styles.container, style]} accessibilityRole="summary">
      {/* Pastille, titre, message et bouton arrivent l'un après l'autre */}
      <Appear index={0}>
        <View style={[styles.halo, { backgroundColor: colors.primarySoft }]}>
          <Icon name={icon} size={36} color={colors.primary} />
        </View>
      </Appear>
      <Appear index={1}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      </Appear>
      {message ? (
        <Appear index={2}>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            {message}
          </Text>
        </Appear>
      ) : null}
      {actionLabel && onAction ? (
        <Appear index={3}>
          <Button
            title={actionLabel}
            onPress={onAction}
            style={styles.action}
          />
        </Appear>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.five,
    gap: Spacing.two,
  },
  halo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.two,
  },
  title: { fontSize: Type.section, fontWeight: "700", textAlign: "center" },
  message: { fontSize: Type.body, lineHeight: 24, textAlign: "center" },
  action: { marginTop: Spacing.three },
});
