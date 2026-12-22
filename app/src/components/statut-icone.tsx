/**
 * État à droite d'une ligne : pictogramme et mot, gris ; rouge seulement en alerte.
 */
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Icon, Icons } from "@/components/ui/icon";
import { useDesign } from "@/hooks/use-design";
import { usePop } from "@/hooks/use-pop";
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
  // Changement d'état (ex. « À faire » → « Fait ») : la pastille arrive de 0,25 à 1
  const pop = usePop(statut.libelle, 0.25);
  const fg = statut.ton === "danger" ? colors.danger : colors.textSecondary;
  return (
    <View
      style={[styles.boite, etroit && { width: 52 }]}
      accessible
      accessibilityLabel={`État : ${statut.libelle}`}
      testID={testID}
    >
      <Animated.View style={pop}>
        <Icon name={Icons[statut.picto]} size={etroit ? 20 : 22} color={fg} />
      </Animated.View>
      <Text style={[styles.mot, { color: fg }]} numberOfLines={2}>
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
