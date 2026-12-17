/**
 * Écran affiché quand une page plante (au lieu d'une page blanche) : message de l'erreur
 * et « Réessayer ». Le plantage est signalé tout seul (Ludwig seulement) (services/plantages.ts).
 * Sans les fournisseurs de thème, qui peuvent eux-mêmes être en cause.
 */
import { router, type ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { signalerPlantage } from "@/services/plantages";

export function ErreurEcran({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void signalerPlantage(error, "ecran");
  }, [error]);
  const pile = (error.stack ?? "").split("\n").slice(1, 4).join("\n");
  return (
    <ScrollView
      style={styles.fond}
      contentContainerStyle={styles.corps}
      testID="erreur-ecran"
    >
      <Text style={styles.titre}>
        Cette page n&apos;a pas pu s&apos;afficher
      </Text>
      <Text style={styles.texte}>
        Le problème est signalé automatiquement. Touchez « Réessayer » ou
        revenez à l&apos;accueil.
      </Text>
      <Pressable
        onPress={() => void retry()}
        accessibilityRole="button"
        style={styles.bouton}
        testID="erreur-reessayer"
      >
        <Text style={styles.boutonTexte}>Réessayer</Text>
      </Pressable>
      <Pressable
        onPress={() => router.replace("/")}
        accessibilityRole="button"
        style={styles.boutonSecondaire}
        testID="erreur-accueil"
      >
        <Text style={styles.boutonSecondaireTexte}>
          Retour à l&apos;accueil
        </Text>
      </Pressable>
      <Text style={styles.erreur} selectable>
        {error.name}: {error.message}
        {pile ? `\n\n${pile.trim()}` : ""}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: "#111" },
  corps: { padding: 24, paddingTop: 72, gap: 16 },
  titre: { color: "#fff", fontSize: 22, fontWeight: "700" },
  texte: { color: "#ccc", fontSize: 17, lineHeight: 24 },
  erreur: {
    color: "#ff8a80",
    fontSize: 14,
    fontFamily: "monospace",
    backgroundColor: "#222",
    padding: 12,
    borderRadius: 12,
  },
  bouton: {
    backgroundColor: "#6b8cff",
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  boutonTexte: { color: "#000", fontSize: 18, fontWeight: "600" },
  boutonSecondaire: {
    borderColor: "#6b8cff",
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  boutonSecondaireTexte: { color: "#6b8cff", fontSize: 18, fontWeight: "600" },
});
