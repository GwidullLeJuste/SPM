/**
 * Verrou de l'application (téléphone) : à l'ouverture, et au retour après 5 minutes en
 * arrière-plan, Face ID / empreinte ou le code du téléphone est demandé. Les données
 * gardées pour travailler sans réseau ne s'affichent qu'après. Sans code sur le
 * téléphone, pas de verrou.
 */
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

const DELAI_MS = 5 * 60_000;

export function Verrou() {
  const { colors } = useDesign();
  const [verrouille, setVerrouille] = useState(
    Platform.OS === "ios" || Platform.OS === "android",
  );
  const [protege, setProtege] = useState<boolean | null>(null);
  const quitte = useRef<number | null>(null);
  const enCours = useRef(false);

  const deverrouiller = useCallback(async () => {
    if (enCours.current) return;
    enCours.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({
        promptMessage: "Ouvrir SPM Bons",
        cancelLabel: "Annuler",
        disableDeviceFallback: false, // le code du téléphone est accepté
      });
      if (r.success) setVerrouille(false);
    } finally {
      enCours.current = false;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    void LocalAuthentication.getEnrolledLevelAsync()
      .then((n) => {
        const oui = n !== LocalAuthentication.SecurityLevel.NONE;
        setProtege(oui);
        if (oui) void deverrouiller();
        else setVerrouille(false);
      })
      .catch(() => {
        setProtege(false);
        setVerrouille(false);
      });
    const sub = AppState.addEventListener("change", (etat) => {
      if (etat === "background") quitte.current = Date.now();
      if (
        etat === "active" &&
        quitte.current &&
        Date.now() - quitte.current > DELAI_MS
      ) {
        quitte.current = null;
        setVerrouille(true);
        void deverrouiller();
      }
    });
    return () => sub.remove();
  }, [deverrouiller]);

  if (!verrouille || protege === false) return null;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.fond,
        { backgroundColor: colors.background },
      ]}
      testID="verrou"
    >
      <Icon name={Icons.lock} size={44} color={colors.primary} />
      <Text style={[styles.titre, { color: colors.text }]}>
        SPM Bons est verrouillé
      </Text>
      <Text style={[styles.texte, { color: colors.textSecondary }]}>
        Face ID, l'empreinte ou le code du téléphone protège les bons, les
        adresses et les codes d'accès gardés sur ce téléphone.
      </Text>
      <Button
        title="Déverrouiller"
        icon={Icons.lock}
        onPress={() => void deverrouiller()}
        testID="deverrouiller-appli"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fond: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.four,
    gap: Spacing.three,
    zIndex: 1000,
  },
  titre: { fontSize: Type.title, fontWeight: "700", textAlign: "center" },
  texte: { fontSize: Type.body, textAlign: "center", maxWidth: 360 },
});
