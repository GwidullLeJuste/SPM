/**
 * Pastille d'état bien visible à droite d'une ligne : rond de couleur avec pictogramme blanc,
 * et le mot en dessous (jamais la couleur seule).
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { useDesign } from "@/hooks/use-design";
import type { StatutVisuel } from "@/lib/statut-visuel";

export function StatutIcone({
  statut,
  testID,
}: {
  statut: StatutVisuel;
  testID?: string;
}) {
  const { colors } = useDesign();
  const fond =
    statut.ton === "neutral" ? colors.textSecondary : colors[statut.ton];
  return (
    <View
      style={styles.boite}
      accessible
      accessibilityLabel={`État : ${statut.libelle}`}
      testID={testID}
    >
      <View style={[styles.rond, { backgroundColor: fond }]}>
        <Icon name={Icons[statut.picto]} size={16} color="#FFFFFF" />
      </View>
      <Text style={[styles.mot, { color: fond }]} numberOfLines={2}>
        {statut.libelle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  boite: { width: 62, alignItems: "center", gap: 3 },
  rond: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  mot: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 13,
  },
});
