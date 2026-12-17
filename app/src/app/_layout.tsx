import { MotDePasseObligatoire } from "@/components/mot-de-passe-obligatoire";
import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  type Href,
  type NativeStackHeaderProps,
  usePathname,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { BandeauHorsLigne } from "@/components/bandeau-hors-ligne";
import { FileViewerHost } from "@/components/file-viewer";
import { Verrou } from "@/components/verrou";
import { ChoiceHost } from "@/components/choice-sheet";
import { CocheHost } from "@/components/coche";
import { ToastHost } from "@/components/toast";
import { PrintPreviewHost } from "@/components/print-preview";
import { AppHeader } from "@/components/ui/app-header";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { LoadingView } from "@/components/ui/loading-view";
import { Colors, FONDS, type FondId } from "@/constants/theme";
import { useEffect, type ReactNode } from "react";
import {
  AffichageDuCompte,
  AppStyleProvider,
  useAppStyle,
} from "@/hooks/use-app-style";
import { setMonAffichage } from "@/services/users";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useDesign } from "@/hooks/use-design";
import { useReduceMotion } from "@/hooks/use-reduce-motion";
import {
  ecouterOuvertures,
  enregistrerAppareil,
} from "@/services/notifications";
import { vider } from "@/services/file-envoi";
import { MontreSync } from "@/components/montre-sync";
import { WidgetsSync } from "@/components/widgets-sync";
import { viderWidgets } from "@/widgets";
import { installerToucherWeb } from "@/lib/toucher-web";
import { installerSuiviPlantages, noterEcran } from "@/services/plantages";

// Web tactile (iPhone) : aucun toucher perdu sur les boutons
installerToucherWeb();
// Erreurs non rattrapées : envoyées au patron comme « plantage » (sans service extérieur)
installerSuiviPlantages();

function navigationTheme(dark: boolean, fond: FondId) {
  const base = dark ? DarkTheme : DefaultTheme;
  const c = {
    ...(dark ? Colors.dark : Colors.light),
    ...(fond === "bleu" ? {} : FONDS[fond][dark ? "dark" : "light"]),
  };
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.background,
      card: c.background,
      text: c.text,
      border: c.border,
      notification: c.danger,
    },
  };
}

/** Thème de navigation qui suit la couleur de fond choisie. */
function ThemeFond({ dark, children }: { dark: boolean; children: ReactNode }) {
  const { fond } = useAppStyle();
  return (
    <ThemeProvider value={navigationTheme(dark, fond)}>
      {children}
    </ThemeProvider>
  );
}

/**
 * En-tête des écrans empilés. Règle de toute l'appli : une page ouverte par-dessus (venue de
 * la droite) a « Retour » à gauche ; une fenêtre montée du bas (modale, comme les fiches
 * « Commande de matériel ») a une croix à droite.
 */
function StackHeader({
  back,
  options,
  route,
  navigation,
}: NativeStackHeaderProps) {
  const { colors } = useDesign();
  const title = typeof options.title === "string" ? options.title : route.name;
  const modal =
    options.presentation === "modal" || options.presentation === "formSheet";
  const droite = options.headerRight?.({
    tintColor: colors.primary,
    canGoBack: Boolean(back),
  });
  // (ouverte sans page d'avant, par un lien : la croix ramène à l'accueil)
  const croix = modal ? (
    <IconButton
      icon={Icons.close}
      accessibilityLabel="Fermer"
      onPress={() => (back ? navigation.goBack() : router.replace("/"))}
      testID="fermer-ecran"
    />
  ) : null;
  return (
    <AppHeader
      title={title}
      onBack={back && !modal ? () => navigation.goBack() : undefined}
      right={
        croix ? (
          <>
            {droite}
            {croix}
          </>
        ) : (
          droite
        )
      }
      safeTop={!(modal && Platform.OS === "ios")}
    />
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();
  const reduceMotion = useReduceMotion();
  const uid = user?.uid;

  // Notifications : ce téléphone est enregistré à la connexion ; toucher une
  // notification ouvre le bon, le document ou la facture concernés
  // Déconnexion : les widgets (écran verrouillé, voiture) n'affichent plus rien
  useEffect(() => {
    if (!loading && !uid) viderWidgets();
  }, [loading, uid]);

  useEffect(() => {
    if (!uid) return;
    void enregistrerAppareil(uid);
    // Hors connexion : renvoie ce qui attendait (après un redémarrage de l'appli)
    void vider();
    return ecouterOuvertures((url) => router.push(url as Href));
  }, [uid]);

  if (loading) return <LoadingView message="Connexion…" forme="roue" />;

  const signedIn = user !== null;
  // Mot de passe temporaire donné par un patron : la personne choisit le sien d'abord
  if (user?.mdpTemporaire) return <MotDePasseObligatoire />;

  return (
    <>
      {/* Apparence (verre, fond) liée au compte : la même sur téléphone et ordinateur */}
      <AffichageDuCompte
        uid={uid ?? null}
        affichage={user?.affichage}
        enregistrer={setMonAffichage}
      />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: "minimal",
          // En-tête flottant : le contenu défile dessous (<Screen> réserve la place)
          headerTransparent: true,
          header: (props) => <StackHeader {...props} />,
          animation: reduceMotion ? "none" : "default",
        }}
      >
        {/* Écrans réservés aux utilisateurs connectés ; sinon redirection vers /login */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="bon/nouveau"
            options={{ title: "Saisir un bon", presentation: "modal" }}
          />
          <Stack.Screen name="bon/[id]" options={{ title: "Bon de travaux" }} />
          <Stack.Screen
            name="document/nouveau"
            options={{ title: "Nouveau document", presentation: "modal" }}
          />
          <Stack.Screen name="document/[id]" options={{ title: "Document" }} />
          <Stack.Screen name="contact/[id]" options={{ title: "Fiche" }} />
          <Stack.Screen
            name="commandes"
            options={{ title: "Commandes de matériel" }}
          />
          <Stack.Screen name="y-aller" options={{ headerShown: false }} />
          <Stack.Screen name="heures" options={{ title: "Heures" }} />
          <Stack.Screen
            name="retours"
            options={{ title: "Signaler ou proposer" }}
          />
          <Stack.Screen name="plantages" options={{ title: "Plantages" }} />
          <Stack.Screen
            name="parametres"
            options={{ title: "Paramètres de l'entreprise" }}
          />
          <Stack.Screen
            name="modifications-refusees"
            options={{ title: "Pas enregistré" }}
          />
          <Stack.Screen name="mon-compte" options={{ title: "Mon compte" }} />
          <Stack.Screen name="equipe" options={{ title: "Équipe" }} />
        </Stack.Protected>

        {/* Connecté sur /login → l'écran disparaît et on revient sur (tabs) */}
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      {signedIn && <BandeauHorsLigne />}
      {signedIn && <Verrou />}
      {signedIn && <WidgetsSync />}
      {signedIn && <MontreSync />}
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const dark = colorScheme === "dark";
  const chemin = usePathname();
  useEffect(() => noterEcran(chemin), [chemin]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppStyleProvider>
        <ThemeFond dark={dark}>
          <AuthProvider>
            <RootNavigator />
            <FileViewerHost />
            <ChoiceHost />
            <ToastHost />
            <CocheHost />
            <PrintPreviewHost />
            <StatusBar style={dark ? "light" : "dark"} />
          </AuthProvider>
        </ThemeFond>
      </AppStyleProvider>
    </GestureHandlerRootView>
  );
}

/** Page qui plante : message de l'erreur au lieu d'une page blanche */
export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
