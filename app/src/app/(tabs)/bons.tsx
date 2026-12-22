/**
 * Onglet « Bons » : tous les bons de travaux (recherche, période, état), sorti de Documents
 * pour être trouvé du premier coup.
 */
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { OmbreSurFond, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

import { DocumentsEcran } from "./documents";

export default function BonsOnglet() {
  const { colors, fondImage } = useDesign();
  return (
    <DocumentsEcran
      onglet="bt"
      entete={
        <View style={styles.tete}>
          <Text
            style={[
              styles.titre,
              { color: colors.surFond },
              fondImage && OmbreSurFond,
            ]}
            accessibilityRole="header"
          >
            Bons
          </Text>
          <IconButton
            icon={Icons.add}
            accessibilityLabel="Ajouter un bon"
            onPress={() => router.push("/bon/nouveau")}
            testID="ajouter-bon"
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  tete: { flexDirection: "row", alignItems: "center" },
  titre: { flex: 1, fontSize: Type.largeTitle, fontWeight: "800" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
