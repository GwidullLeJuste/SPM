/**
 * État d'un bon ou d'un document écrit en entier dans la ligne (« À planifier », « Validé »),
 * en gris sur une seule ligne ; en rouge seulement quand il faut réagir.
 */
import { StyleSheet, Text } from "react-native";

import { Type } from "@/constants/theme";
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
  return (
    <Text
      style={[
        styles.mot,
        {
          color: statut.ton === "danger" ? colors.danger : colors.textSecondary,
        },
      ]}
      numberOfLines={1}
      accessibilityLabel={`État : ${statut.libelle}`}
      testID={testID}
    >
      {statut.libelle}
    </Text>
  );
}

const styles = StyleSheet.create({
  mot: { fontSize: Type.small, fontWeight: "600", flexShrink: 0 },
});
