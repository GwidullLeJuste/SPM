/**
 * « Attestation » et « Devis » côte à côte sur un rendez-vous (fiche du calendrier, « En ce
 * moment » de l'accueil). Avec un bon : le document est prérempli (adresse, locataire,
 * gestionnaire) ; sans bon (événement) : on choisit le rendez-vous ou la fiche de l'annuaire.
 */
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Spacing } from "@/constants/theme";

type Props = {
  /** Bon du rendez-vous (absent pour un événement sans bon) */
  woId?: string | null;
  /** À appeler avant d'ouvrir le document (fermer la fiche) */
  avant?: () => void;
  testID?: string;
};

export function BoutonsDocuments({ woId, avant, testID = "docs-rdv" }: Props) {
  const ouvrir = (type: "attestation" | "devis") => {
    avant?.();
    router.push({
      pathname: "/document/nouveau",
      params: woId ? { wo: woId, type } : { type },
    });
  };
  return (
    <View style={styles.row} testID={testID}>
      <Button
        title="Attestation"
        icon={Icons.documents}
        size="medium"
        variant="secondary"
        onPress={() => ouvrir("attestation")}
        style={styles.flex}
        testID={`${testID}-attestation`}
      />
      <Button
        title="Devis"
        icon={Icons.documents}
        size="medium"
        variant="secondary"
        onPress={() => ouvrir("devis")}
        style={styles.flex}
        testID={`${testID}-devis`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: Spacing.two },
  flex: { flex: 1 },
});
