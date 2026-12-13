/**
 * Pastille de « On vous doit … » : demande le remboursement au patron et aux secrétaires
 * (notification) ; une fois demandé, affiche la date et permet de relancer.
 */
import { StyleSheet, Text } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { formatDateShortFr } from "@/lib/format";
import type { RelanceRemboursement } from "@/types/models";

/** « 13/12 » */
const jourMois = (ms: number) => formatDateShortFr(ms).slice(0, 5);

export function PastilleRemboursement({
  relance,
  onPress,
}: {
  relance: RelanceRemboursement | null;
  onPress: () => void;
}) {
  const { colors } = useDesign();
  const demande = !!relance;
  const fond = demande ? colors.warningSoft : colors.primary;
  const texte = demande ? colors.warning : colors.onPrimary;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        demande
          ? `Remboursement demandé le ${formatDateShortFr(relance.demandeLe)}, relancer`
          : "Demander le remboursement"
      }
      style={[styles.pastille, { backgroundColor: fond }]}
      testID="pastille-remboursement"
    >
      <Icon
        name={demande ? Icons.check : Icons.envoye}
        size={16}
        color={texte}
      />
      <Text style={[styles.texte, { color: texte }]} numberOfLines={1}>
        {demande ? `Demandé le ${jourMois(relance.demandeLe)}` : "Demander"}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pastille: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
  },
  texte: { fontSize: Type.small, fontWeight: "700", textAlign: "center" },
});
