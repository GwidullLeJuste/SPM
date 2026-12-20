/**
 * Verrou de l'application (téléphone) : à l'ouverture, et au retour après 5 minutes en
 * arrière-plan, Face ID / empreinte ou le code du téléphone est demandé. Les données
 * gardées pour travailler sans réseau ne s'affichent qu'après. Sans code sur le
 * téléphone, pas de verrou.
 *
 * Sur iPhone, une fenêtre (Sheet, page modale) ouverte avant ou après le verrouillage reste
 * au-dessus de l'appli : chaque couche dessine donc sa propre couverture `CouvercleVerrou`
 * (page de base ici, Sheet, signature, pages modales via `avecVerrou`), F15 et F33.
 */
import * as LocalAuthentication from "expo-local-authentication";
import {
  type ComponentType,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ActionSheetIOS,
  AppState,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

const DELAI_MS = 5 * 60_000;

// État partagé : toutes les couches lisent le même verrou
let verrouActif = false;
let demanderDeverrouillage: () => void = () => undefined;
const abonnes = new Set<() => void>();
function publier(actif: boolean) {
  if (actif === verrouActif) return;
  verrouActif = actif;
  abonnes.forEach((f) => f());
}
const sAbonner = (f: () => void) => {
  abonnes.add(f);
  return () => abonnes.delete(f);
};

/** true tant que l'appli est verrouillée (en-têtes des pages modales cachés, etc.) */
export function useVerrouille(): boolean {
  return useSyncExternalStore(
    sAbonner,
    () => verrouActif,
    () => false,
  );
}

export function Verrou() {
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
        promptMessage: "Ouvrir SPM",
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
        Keyboard.dismiss(); // le clavier iPhone resterait au-dessus du verrou
        // Liste de choix iPhone : au-dessus de tout, fermée aussi
        if (Platform.OS === "ios") ActionSheetIOS.dismissActionSheet();
        setVerrouille(true);
        void deverrouiller();
      }
    });
    return () => sub.remove();
  }, [deverrouiller]);

  const actif = verrouille && protege !== false;
  // Avant l'affichage : aucune image de l'appli sans couverture (démarrage, reverrouillage)
  useLayoutEffect(() => {
    demanderDeverrouillage = () => void deverrouiller();
    publier(actif);
  }, [actif, deverrouiller]);
  useEffect(() => () => publier(false), []); // déconnexion : plus de verrou

  return <CouvercleVerrou />;
}

/** Couverture du verrou : à dessiner en dernier dans chaque couche (page, Sheet, page modale). */
export function CouvercleVerrou() {
  const { colors } = useDesign();
  const actif = useVerrouille();
  if (!actif) return null;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.fond,
        { backgroundColor: colors.background },
      ]}
      testID="verrou"
      accessibilityViewIsModal
    >
      <Icon name={Icons.lock} size={44} color={colors.primary} />
      <Text style={[styles.titre, { color: colors.text }]}>
        SPM est verrouillé
      </Text>
      <Text style={[styles.texte, { color: colors.textSecondary }]}>
        Face ID, l&apos;empreinte ou le code du téléphone protège les bons, les
        adresses et les codes d&apos;accès gardés sur ce téléphone.
      </Text>
      <Button
        title="Déverrouiller"
        icon={Icons.lock}
        onPress={() => demanderDeverrouillage()}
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
  page: { flex: 1 },
  titre: { fontSize: Type.title, fontWeight: "700", textAlign: "center" },
  texte: { fontSize: Type.body, textAlign: "center", maxWidth: 360 },
});

/** Page modale (presentation: "modal") : sa propre couverture, au-dessus de son contenu */
export function avecVerrou<P extends object>(Ecran: ComponentType<P>) {
  return function EcranVerrouille(props: P) {
    return (
      <View style={styles.page}>
        <Ecran {...props} />
        <CouvercleVerrou />
      </View>
    );
  };
}
