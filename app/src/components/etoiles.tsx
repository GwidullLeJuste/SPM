/**
 * Note sur 5 étoiles (avis du locataire). Un appui sur l'étoile déjà choisie retire la note.
 * Le chiffre est écrit à côté : la note ne repose jamais sur la couleur seule.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

const OR = "#E3A008";

export function Etoiles({
  note,
  onChange,
  taille = 34,
  testID,
}: {
  note: number;
  /** Absent : lecture seule */
  onChange?: (n: number) => void;
  taille?: number;
  testID?: string;
}) {
  const { colors } = useDesign();
  return (
    <View
      style={styles.ligne}
      accessibilityRole={onChange ? "adjustable" : "text"}
      accessibilityLabel={
        note ? `${note} étoile${note > 1 ? "s" : ""} sur 5` : "Pas de note"
      }
      testID={testID}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const pleine = n <= note;
        // Étoile pleine dessinée en texte (U+2605) : même rendu partout, sans emoji
        const etoile = (
          <Text
            style={{
              fontSize: taille,
              lineHeight: taille * 1.15,
              color: pleine ? OR : colors.border,
            }}
            importantForAccessibility="no"
          >
            {"\u2605"}
          </Text>
        );
        return onChange ? (
          <Pressable
            key={n}
            hitSlop={4}
            onPress={() => onChange(n === note ? 0 : n)}
            accessibilityRole="button"
            accessibilityLabel={`${n} étoile${n > 1 ? "s" : ""}`}
            accessibilityState={{ selected: pleine }}
            testID={testID ? `${testID}-${n}` : undefined}
          >
            {etoile}
          </Pressable>
        ) : (
          <View key={n}>{etoile}</View>
        );
      })}
      <Text style={[styles.chiffre, { color: colors.textSecondary }]}>
        {note ? `${note}/5` : "—"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.one },
  chiffre: { fontSize: Type.body, fontWeight: "600", marginLeft: Spacing.two },
});
