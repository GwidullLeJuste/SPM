/**
 * Deux gros boutons sur un rendez-vous : « Y aller » (Plans, Waze, Google Maps…) et
 * « Prévenir » (SMS au locataire ou au gardien, texte prérempli à relire avant l'envoi).
 */
import { Platform, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Spacing } from "@/constants/theme";
import { openItinerary } from "@/lib/contact-actions";
import { formatAdresse } from "@/lib/format";
import {
  destinataireMessage,
  messageRendezVous,
  smsAvecTexte,
} from "@/lib/message-locataire";
import { openUrl } from "@/lib/open-url";
import { showToast } from "@/lib/toast";
import { getEntreprise } from "@/services/entreprise";
import type { WorkOrder } from "@/types/models";

type Props = {
  wo: Pick<
    WorkOrder,
    | "id"
    | "adresse"
    | "rdv"
    | "objet"
    | "bailleur"
    | "locataire"
    | "contactSurPlace"
  >;
};

export function ActionsRdv({ wo }: Props) {
  const adresse = formatAdresse(wo.adresse);
  const dest = destinataireMessage(wo);
  if (!adresse && !dest) return null;

  const prevenir = async () => {
    if (!dest) return;
    try {
      const entreprise = await getEntreprise();
      const url = smsAvecTexte(
        dest.telephone,
        messageRendezVous(wo, entreprise),
        Platform.OS,
      );
      if (url) openUrl(url);
    } catch {
      showToast("Le message n'a pas pu être préparé.");
    }
  };

  return (
    <View style={styles.row}>
      {adresse ? (
        <Button
          title="Y aller"
          icon={Icons.navigate}
          size="medium"
          onPress={() => void openItinerary(wo.adresse)}
          style={styles.flex}
          testID={`y-aller-${wo.id}`}
        />
      ) : null}
      {dest ? (
        <Button
          title="Prévenir"
          icon={Icons.message}
          size="medium"
          variant="secondary"
          onPress={() => void prevenir()}
          style={styles.flex}
          testID={`prevenir-${wo.id}`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: Spacing.two },
  flex: { flex: 1 },
});
