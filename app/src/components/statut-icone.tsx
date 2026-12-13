/**
 * Pastille d'état bien visible à droite d'une ligne : rond de couleur avec pictogramme blanc,
 * et le mot en dessous (jamais la couleur seule).
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { Pastille } from "@/components/ui/pastille";
import { useDesign } from "@/hooks/use-design";
import type { StatutVisuel } from "@/lib/statut-visuel";

export function StatutIcone({
  statut,
  etroit,
  testID,
}: {
  statut: StatutVisuel;
  etroit?: boolean;
  testID?: string;
}) {
  const { colors } = useDesign();
  const fond =
    statut.ton === "neutral" ? colors.textSecondary : colors[statut.ton];
  return (
    <View
      style={[styles.boite, etroit && { width: 52 }]}
      accessible
      accessibilityLabel={`État : ${statut.libelle}`}
      testID={testID}
    >
      <Pastille couleur={fond} size={etroit ? 26 : 28}>
        {(fg) => <Icon name={Icons[statut.picto]} size={16} color={fg} />}
      </Pastille>
      <Text style={[styles.mot, { color: fond }]} numberOfLines={2}>
        {statut.libelle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  boite: { width: 62, alignItems: "center", gap: 3 },
  mot: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 13,
  },
});
