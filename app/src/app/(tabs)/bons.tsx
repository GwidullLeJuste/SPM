/**
 * Onglet « Bons » : tous les bons de travaux (recherche, période, état), sorti de Documents
 * pour être trouvé du premier coup.
 */
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { BonChoisiContext } from "@/components/bon-choisi";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { Layout, OmbreSurFond, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useLayoutFormat } from "@/hooks/use-layout-format";

import { FicheBon } from "../bon/[id]";

import { DocumentsEcran } from "./documents";

export default function BonsOnglet() {
  const { colors, fondImage } = useDesign();
  const format = useLayoutFormat();
  const { width } = useWindowDimensions();
  const large = format !== "mobile";
  const [id, choisir] = useState<string | null>(null);
  const volet = useMemo(() => (large ? { id, choisir } : null), [large, id]);
  const dispo =
    width -
    (format === "desktop" ? Layout.sidebarWidth : Layout.sidebarCompactWidth);
  const liste = (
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
  // La liste garde la même place dans l'arbre : plier ou déplier ne perd ni recherche ni position
  return (
    <BonChoisiContext value={volet}>
      <View style={styles.volets}>
        <View
          style={
            large
              ? { width: Math.min(420, Math.max(290, dispo * 0.42)) }
              : styles.plein
          }
        >
          {liste}
        </View>
        {large ? (
          <View style={styles.plein}>
            {id ? (
              <FicheBon key={id} id={id} volet />
            ) : (
              <Text
                style={[
                  styles.vide,
                  { color: colors.surFond },
                  fondImage && OmbreSurFond,
                ]}
              >
                Choisissez un bon dans la liste.
              </Text>
            )}
          </View>
        ) : null}
      </View>
    </BonChoisiContext>
  );
}

const styles = StyleSheet.create({
  tete: { flexDirection: "row", alignItems: "center" },
  volets: { flex: 1, flexDirection: "row" },
  plein: { flex: 1 },
  vide: { padding: Spacing.five, fontSize: Type.body, textAlign: "center" },
  titre: { flex: 1, fontSize: Type.largeTitle, fontWeight: "800" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
