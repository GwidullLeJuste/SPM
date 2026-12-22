/**
 * « SMS à <nom> » : messages tout prêts, texte montré en entier, puis Messages s'ouvre.
 * L'appli n'envoie rien : c'est la personne qui appuie sur Envoyer.
 */
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  destinataireMessage,
  messagesRapides,
  smsAvecTexte,
} from "@/lib/message-locataire";
import { openUrl } from "@/lib/open-url";
import { getEntreprise } from "@/services/entreprise";
import type { WorkOrder } from "@/types/models";

export function SmsSheet({
  wo,
  onClose,
}: {
  wo: Parameters<typeof messagesRapides>[0] & Pick<WorkOrder, "id">;
  onClose: () => void;
}) {
  const { colors } = useDesign();
  const [sigle, setSigle] = useState("SPM");
  const [telIntervention, setTel] = useState<string | undefined>();
  const [choix, setChoix] = useState("arrive");
  // feuille montée à l'ouverture : l'heure des messages est celle-là
  const [ouvertA] = useState(() => Date.now());
  const dest = destinataireMessage(wo);

  useEffect(() => {
    getEntreprise()
      .then((e) => {
        setSigle(e.sigle);
        setTel(e.telIntervention);
      })
      // sans la fiche entreprise, les messages sont signés « SPM »
      .catch(() => {});
  }, []);

  if (!dest) return null;
  const messages = messagesRapides(wo, { sigle, telIntervention }, ouvertA);
  const actif = messages.find((m) => m.id === choix) ?? messages[0];

  return (
    <Sheet
      visible
      onClose={onClose}
      title={`SMS à ${dest.nom || "ce numéro"}`}
    >
      <View style={styles.liste}>
        {messages.map((m) => (
          <Button
            key={m.id}
            title={m.titre}
            variant={m.id === actif.id ? "primary" : "secondary"}
            onPress={() => setChoix(m.id)}
            fullWidth
            testID={`sms-choix-${m.id}`}
          />
        ))}
        <View style={[styles.apercu, { backgroundColor: colors.card }]}>
          <Text style={[styles.texte, { color: colors.text }]} selectable>
            {actif.texte}
          </Text>
        </View>
        <Button
          title="Ouvrir dans Messages"
          icon={Icons.message}
          size="xl"
          fullWidth
          testID="sms-ouvrir"
          onPress={() => {
            const url = smsAvecTexte(dest.telephone, actif.texte, Platform.OS);
            if (url) openUrl(url);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  liste: { gap: Spacing.two, padding: Spacing.three },
  apercu: { borderRadius: Radius.cardIos, padding: Spacing.three },
  texte: { fontSize: Type.body, lineHeight: 24 },
});
