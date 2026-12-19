/**
 * État d'un bon ou d'un document écrit en entier dans la ligne (« À planifier », « Validé »),
 * pictogramme et mot de la même couleur, en 14 px sur une seule ligne : jamais la couleur seule,
 * jamais un mot coupé sous une icône.
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import type { StatutVisuel } from "@/lib/statut-visuel";

export function StatutMot({
  statut,
  testID,
}: {
  statut: StatutVisuel;
  testID?: string;
}) {
  const { colors } = useDesign();
  const fg =
    statut.ton === "neutral" ? colors.textSecondary : colors[statut.ton];
  const bg =
    statut.ton === "neutral"
      ? colors.backgroundSelected
      : colors[`${statut.ton}Soft`];
  return (
    <View
      style={[styles.pilule, { backgroundColor: bg }]}
      accessible
      accessibilityLabel={`État : ${statut.libelle}`}
      testID={testID}
    >
      <Icon name={Icons[statut.picto]} size={14} color={fg} />
      <Text style={[styles.mot, { color: fg }]} numberOfLines={1}>
        {statut.libelle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pilule: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    flexShrink: 0,
  },
  mot: { fontSize: Type.caption, fontWeight: "700" },
});
