/**
 * Encadré « matériel » d'un rendez-vous : non faisable (rouge) tant que le matériel n'est pas
 * arrivé, à récupérer ou disponible chez un fournisseur (orange), sinon où il est (vert).
 * Une ligne par matériel ; un appui ouvre les commandes.
 */
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import type { EtatMateriel } from "@/lib/commandes";

export function MaterielRdv({
  etat,
  onOpen,
}: {
  etat: EtatMateriel | null | undefined;
  /** Avant d'ouvrir l'écran des commandes (fermer la fiche) */
  onOpen?: () => void;
}) {
  const { colors } = useDesign();
  if (!etat) return null;
  return (
    <PressableScale
      onPress={() => {
        onOpen?.();
        router.push("/commandes");
      }}
      accessibilityRole="button"
      accessibilityLabel={`${etat.nonFaisable ? "Intervention non faisable. " : ""}${etat.texte}`}
      testID="fiche-materiel"
      style={[
        styles.boite,
        {
          backgroundColor: colors[`${etat.ton}Soft`],
          borderColor: colors[etat.ton],
        },
      ]}
    >
      <Text style={[styles.titre, { color: colors[etat.ton] }]}>
        {etat.nonFaisable ? "Intervention non faisable" : etat.court}
      </Text>
      {etat.lignes.map((l, i) => (
        <Text key={i} style={[styles.ligne, { color: colors.text }]}>
          {l}
        </Text>
      ))}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  boite: {
    borderWidth: 1.5,
    borderRadius: Radius.medium,
    padding: Spacing.two,
    gap: 2,
  },
  titre: { fontSize: Type.small, fontWeight: "800" },
  ligne: { fontSize: Type.small },
});
