/**
 * Onglet « Bons » : tous les bons de travaux (recherche, période, état), sorti de Documents
 * pour être trouvé du premier coup.
 */
import { StyleSheet, Text } from "react-native";

import { Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

import { DocumentsEcran } from "./documents";

export default function BonsOnglet() {
  const { colors } = useDesign();
  return (
    <DocumentsEcran
      onglet="bt"
      entete={
        <Text
          style={[styles.titre, { color: colors.text }]}
          accessibilityRole="header"
        >
          Bons
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  titre: { fontSize: Type.largeTitle, fontWeight: "700" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
