import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { MinTouchSize, Spacing, Type } from "@/constants/theme";
import { useDesign, useTexteSurFond } from "@/hooks/use-design";

type SectionTitleProps = {
  title: string;
  /** Nombre d'éléments, affiché en pastille à droite du titre */
  count?: number;
  /** Couleur de la pastille (ex. 'danger' pour « En retard ») */
  tone?: BadgeTone;
  /** Lien d'action à droite (ex. « Tout voir ») */
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Posé directement sur le fond d'écran (hors d'une carte) */
  surFond?: boolean;
};

/** Titre de section (20 px, gras) avec compteur et action facultatifs. */
export function SectionTitle({
  title,
  count,
  tone = "neutral",
  actionLabel,
  onAction,
  style,
  surFond,
}: SectionTitleProps) {
  const { colors } = useDesign();
  const texteFond = useTexteSurFond();
  return (
    <View style={[styles.row, style]}>
      <Text
        style={[
          styles.title,
          { color: tone === "danger" ? colors.danger : colors.text },
          surFond && texteFond,
        ]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {count !== undefined ? (
        <Badge label={String(count)} tone={tone} style={styles.badge} />
      ) : null}
      <View style={styles.spacer} />
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
        >
          <Text style={[styles.actionText, { color: colors.primary }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
  title: { fontSize: Type.section, fontWeight: "700", flexShrink: 1 },
  badge: { alignSelf: "center" },
  spacer: { flex: 1 },
  action: { minHeight: MinTouchSize - 8, justifyContent: "center" },
  actionText: { fontSize: Type.body, fontWeight: "600" },
});
