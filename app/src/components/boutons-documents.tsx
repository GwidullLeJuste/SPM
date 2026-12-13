/**
 * « Attestation » et « Devis » côte à côte sur un rendez-vous (fiche du calendrier, « En ce
 * moment » de l'accueil). Avec un bon : le document est prérempli (adresse, locataire,
 * gestionnaire) ; sans bon (événement) : on choisit le rendez-vous ou la fiche de l'annuaire.
 */
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Icons } from "@/components/ui/icon";
import { Tuile } from "@/components/ui/tuile";
import { Spacing } from "@/constants/theme";

type Props = {
  /** Bon du rendez-vous (absent pour un événement sans bon) */
  woId?: string | null;
  /** À appeler avant d'ouvrir le document (fermer la fiche) */
  avant?: () => void;
  /** « Commander » à côté (commande de matériel pour ce bon) */
  onCommander?: () => void;
  /** Retour chez le client (SAV) : nouveau document daté de ce passage (aaaa-mm-jj) */
  retourLe?: string;
  testID?: string;
};

export function BoutonsDocuments({
  woId,
  avant,
  onCommander,
  retourLe,
  testID = "docs-rdv",
}: Props) {
  const ouvrir = (type: "attestation" | "devis") => {
    avant?.();
    router.push({
      pathname: "/document/nouveau",
      params: woId
        ? {
            wo: woId,
            type,
            ...(retourLe ? { nouveau: "1", date: retourLe } : {}),
          }
        : { type },
    });
  };
  // Tuiles (icône au-dessus du texte) : la rangée tient toujours sur l'écran
  return (
    <View style={styles.tuiles} testID={testID}>
      <Tuile
        title="Attestation"
        icon={Icons.documents}
        run={() => ouvrir("attestation")}
        testID={`${testID}-attestation`}
      />
      <Tuile
        title="Devis"
        icon={Icons.documents}
        run={() => ouvrir("devis")}
        testID={`${testID}-devis`}
      />
      {onCommander ? (
        <Tuile
          title="Commander"
          icon={Icons.commander}
          run={onCommander}
          testID={`${testID}-commander`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tuiles: { flexDirection: "row", gap: Spacing.two },
});
