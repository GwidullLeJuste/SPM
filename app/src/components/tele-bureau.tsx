/** Paramètres (administrateurs) : associer la télé du bureau avec le code qu'elle affiche. */
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useDesign } from "@/hooks/use-design";
import { showToast } from "@/lib/toast";
import { associerTele, retirerTeles } from "@/services/tele";

export function TeleBureau() {
  const { colors } = useDesign();
  const [code, setCode] = useState("");
  const [attente, setAttente] = useState(false);
  const faire = async (action: () => Promise<void>, fait: string) => {
    setAttente(true);
    try {
      await action();
      setCode("");
      showToast(fait);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "La télé n'a pas répondu.");
    } finally {
      setAttente(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.text, fontWeight: "700" }}>
        Télé du bureau
      </Text>
      <TextField
        label="Code affiché sur la télé"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        testID="code-tele"
      />
      <Button
        title="Associer la télé"
        variant="secondary"
        disabled={!code.trim()}
        loading={attente}
        onPress={() => faire(() => associerTele(code), "Télé associée")}
        fullWidth
      />
      <Button
        title="Retirer toutes les télés"
        variant="secondary"
        onPress={() => faire(retirerTeles, "Télés retirées")}
        fullWidth
      />
      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
        La télé montre le planning du jour, sans nom de locataire, adresse,
        téléphone ni code.
      </Text>
    </View>
  );
}
