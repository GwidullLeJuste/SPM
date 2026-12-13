/**
 * Petit bandeau (téléphone) : « Hors connexion » et nombre de modifications en attente
 * d'envoi. Rien quand tout est envoyé.
 */
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Type } from "@/constants/theme";
import { texteBandeau } from "@/lib/hors-ligne/logique";
import { useEnLigne } from "@/lib/hors-ligne/reseau";
import { useEnAttente } from "@/services/file-envoi";

export function BandeauHorsLigne() {
  const enLigne = useEnLigne();
  const n = useEnAttente();
  const { bottom } = useSafeAreaInsets();
  const texte = texteBandeau(enLigne, n);
  if (!texte) return null;
  return (
    <View pointerEvents="none" style={[styles.place, { bottom: bottom + 96 }]}>
      <View
        style={[
          styles.pilule,
          { backgroundColor: enLigne ? "#1E3A8A" : "#7C2D12" },
        ]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        testID="bandeau-hors-ligne"
      >
        <Text style={styles.texte}>{texte}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 900,
  },
  pilule: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    maxWidth: "92%",
  },
  texte: {
    color: "#FFFFFF",
    fontSize: Type.caption,
    fontWeight: "600",
    textAlign: "center",
  },
});
