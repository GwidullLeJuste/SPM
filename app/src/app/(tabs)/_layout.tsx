import {
  Tabs,
  BottomTabBarHeightCallbackContext,
  type BottomTabBarProps,
} from "expo-router/js-tabs";
import { noteSesHeures } from "@/lib/heures";
import { router, usePathname } from "expo-router";
import { opsEnAttente, useRefusees } from "@/services/file-envoi";
import { use, useEffect, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
} from "react-native";

import { CalendarLinkSheet } from "@/components/calendar-link-sheet";
import {
  AppBackground,
  BackgroundProvidedContext,
} from "@/components/ui/app-background";
import { OuvrirParametresContext } from "@/components/bouton-parametres";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ListRow } from "@/components/ui/list-row";
import { SettingsSheet } from "@/components/ui/settings-sheet";
import { Sidebar, TabBar, type TabItem } from "@/components/ui/tab-bar";
import { Motion } from "@/constants/theme";
import { useAnnuaireAuto } from "@/hooks/use-annuaire-auto";
import { useAuth } from "@/hooks/use-auth";
import { libelleCompte } from "@/lib/format";
import { useLayoutFormat } from "@/hooks/use-layout-format";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

/** Onglets : icône au trait + libellé court. */
const TAB_ICONS: Record<string, IconName> = {
  index: Icons.home,
  "ma-journee": Icons.enCours,
  calendrier: Icons.calendar,
  bons: Icons.bon,
  documents: Icons.documents,
};

function confirmSignOut(signOut: () => Promise<void>) {
  const run = () => {
    signOut().catch((e: unknown) => {
      const message =
        e instanceof Error ? e.message : "Déconnexion impossible.";
      if (Platform.OS === "web") window.alert(message);
      else Alert.alert("Erreur", message);
    });
  };
  const n = opsEnAttente().length;
  const question = n
    ? `${n > 1 ? `${n} modifications ne sont` : "1 modification n'est"} pas encore envoyée${n > 1 ? "s" : ""} (pas de réseau) : elle${n > 1 ? "s" : ""} sera${n > 1 ? "ont" : ""} perdue${n > 1 ? "s" : ""}. Attendez d'avoir du réseau avant de vous déconnecter. Vous déconnecter quand même ?`
    : "Voulez-vous vous déconnecter ?";
  if (Platform.OS === "web") {
    if (window.confirm(question)) run();
    return;
  }
  Alert.alert("Déconnexion", question, [
    { text: "Annuler", style: "cancel" },
    { text: "Se déconnecter", style: "destructive", onPress: run },
  ]);
}

function tabItems({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps): TabItem[] {
  return state.routes.flatMap((route, index) => {
    const { options } = descriptors[route.key];
    // Onglet masqué (href: null → display: 'none')
    if (
      (options.tabBarItemStyle as { display?: string } | undefined)?.display ===
      "none"
    )
      return [];
    const focused = index === state.index;
    const label =
      typeof options.tabBarLabel === "string"
        ? options.tabBarLabel
        : (options.title ?? route.name);
    return [
      {
        key: route.key,
        label,
        icon: TAB_ICONS[route.name] ?? Icons.home,
        focused,
        accessibilityLabel: options.tabBarAccessibilityLabel,
        testID: options.tabBarButtonTestID,
        onPress: () => {
          const event = emitter.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        },
      },
    ];
  });
}

/** Barre d'onglets : flottante en bas (mobile) ou barre latérale (ordinateur). */
function AppTabBar({
  props,
  onAccount,
}: {
  props: BottomTabBarProps;
  onAccount: () => void;
}) {
  const format = useLayoutFormat();
  const setHeight = use(BottomTabBarHeightCallbackContext);
  const { user } = useAuth();
  const items = tabItems(props);

  useEffect(() => {
    if (format !== "mobile") setHeight?.(0);
  }, [format, setHeight]);

  if (format === "mobile") {
    // Paramètres : roue dentée en haut à droite (BoutonParametres), pas dans la barre
    return <TabBar items={items} onHeight={(h) => setHeight?.(h)} />;
  }

  const compact = format === "desktop-compact";
  return (
    <Sidebar
      items={items}
      compact={compact}
      footer={
        compact ? (
          <View style={styles.center}>
            <IconButton
              icon={Icons.reglages}
              accessibilityLabel="Paramètres"
              onPress={onAccount}
            />
          </View>
        ) : (
          <ListRow
            title="Paramètres"
            subtitle={user?.displayName || "Mon compte"}
            left={<Icon name={Icons.reglages} size={26} />}
            onPress={onAccount}
            chevron={false}
            style={styles.accountRow}
          />
        )
      }
    />
  );
}

/** Changement d'onglet : fondu + léger glissement (aucun si « Réduire les animations »). */
const sceneInterpolator = ({
  current,
}: {
  current: { progress: Animated.Value };
}) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({
      inputRange: [-1, 0, 1],
      outputRange: [0, 1, 0],
    }),
    transform: [
      {
        translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-Motion.slide, 0, Motion.slide],
        }),
      },
    ],
  },
});

/** Compte pour lequel l'onglet d'ouverture a déjà été choisi (une fois par lancement). */
let ouvertPour: string | null = null;

export default function TabsLayout() {
  const { user, role, signOut } = useAuth();
  const pathname = usePathname();
  // Patron et techniciens : « Ma journée » d'abord (choix de Ludwig 24/12). Le technicien
  // l'a déjà en premier onglet ; le patron arrive sur la sienne au lieu de « Suivi ».
  // Seulement à l'ouverture, sur l'accueil (pas si une notification ouvre un bon).
  const aMaJournee = role === "admin" && !user?.afficheSecretaire;
  useEffect(() => {
    // Juste après la connexion, l'adresse est encore /login : attendre l'accueil
    if (!user || ouvertPour === user.uid || pathname === "/login") return;
    ouvertPour = user.uid;
    if (aMaJournee && pathname === "/") router.navigate("/ma-journee");
  }, [user, aMaJournee, pathname]);
  // Annuaire reporté en continu depuis les bons et documents (patron, secrétaires)
  useAnnuaireAuto(role === "admin" || role === "secretaire");
  const format = useLayoutFormat();
  const reduceMotion = useReduceMotion();
  const [accountOpen, setAccountOpen] = useState(false);
  const refusees = useRefusees().length;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const desktop = format !== "mobile";
  const openAccount = () => setAccountOpen(true);
  // Le patron part aussi sur les chantiers : il a en plus la « Ma journée » du technicien
  const ecranMaJournee = (
    <Tabs.Screen
      name="ma-journee"
      options={{ title: "Ma journée", href: aMaJournee ? undefined : null }}
    />
  );

  return (
    <BackgroundProvidedContext value={desktop}>
      <OuvrirParametresContext value={desktop ? null : openAccount}>
      <View style={styles.flex}>
        {desktop ? <AppBackground /> : null}
        <Tabs
          tabBar={(props) => (
            <AppTabBar props={props} onAccount={openAccount} />
          )}
          screenOptions={{
            // Pas d'en-tête sur les onglets : le compte s'ouvre depuis la barre d'onglets
            headerShown: false,
            tabBarPosition: desktop ? "left" : "bottom",
            sceneStyle: desktop ? styles.transparent : undefined,
            ...(reduceMotion
              ? { animation: "none" as const }
              : {
                  sceneStyleInterpolator: sceneInterpolator,
                  transitionSpec: {
                    animation: "timing" as const,
                    config: {
                      duration: Motion.duration.normal,
                      easing: Easing.bezier(...Motion.bezier),
                    },
                  },
                }),
          }}
        >
          {/* Patron (pas Samantha) : « Ma journée » tout à gauche, puis « Suivi »
              (choix de Ludwig 24/12) ; masqué pour les autres rôles */}
          {aMaJournee ? ecranMaJournee : null}
          {/* Visible par tout le monde : « Ma journée » pour un technicien
              (ses interventions du jour), « Suivi » pour le patron et les secrétaires */}
          <Tabs.Screen
            name="index"
            options={{
              title: role === "ouvrier" ? "Ma journée" : "Suivi",
              href: undefined,
            }}
          />
          {aMaJournee ? null : ecranMaJournee}
          <Tabs.Screen name="bons" options={{ title: "Bons" }} />
          <Tabs.Screen name="calendrier" options={{ title: "Agenda" }} />
          <Tabs.Screen
            name="documents"
            options={{
              title: "Documents",
              tabBarAccessibilityLabel:
                "Documents : attestations, devis, factures, commandes et annuaire",
            }}
          />
        </Tabs>
        <SettingsSheet
          visible={accountOpen}
          onClose={() => setAccountOpen(false)}
          userName={user?.displayName}
          userEmail={user?.email}
          roleLabel={user ? libelleCompte(user) : undefined}
          photo={user?.photo}
          onMonCompte={() => {
            setAccountOpen(false);
            router.push("/mon-compte");
          }}
          onEquipe={
            user?.role === "admin"
              ? () => {
                  setAccountOpen(false);
                  router.push("/equipe");
                }
              : undefined
          }
          onCalendar={() => {
            setAccountOpen(false);
            setCalendarOpen(true);
          }}
          onParametres={
            user?.role === "admin"
              ? () => {
                  setAccountOpen(false);
                  router.push("/parametres");
                }
              : undefined
          }
          onHeures={
            user && (noteSesHeures(user) || user.role !== "ouvrier")
              ? {
                  titre:
                    user.role === "ouvrier"
                      ? "Mes heures"
                      : user.role === "admin" && user.technicien
                        ? "Heures"
                        : "Heures des salariés",
                  ouvrir: () => {
                    setAccountOpen(false);
                    router.push("/heures");
                  },
                }
              : undefined
          }
          onSauvegardes={
            user?.role === "admin"
              ? () => {
                  setAccountOpen(false);
                  router.push("/sauvegardes");
                }
              : undefined
          }
          refusees={refusees}
          onRefusees={() => {
            setAccountOpen(false);
            router.push("/modifications-refusees");
          }}
          onRetours={() => {
            setAccountOpen(false);
            router.push("/retours");
          }}
          onPlantages={
            user?.voitPlantages
              ? () => {
                  setAccountOpen(false);
                  router.push("/plantages");
                }
              : undefined
          }
          onSignOut={() => {
            setAccountOpen(false);
            confirmSignOut(signOut);
          }}
        />
        <CalendarLinkSheet
          visible={calendarOpen}
          onClose={() => setCalendarOpen(false)}
        />
      </View>
      </OuvrirParametresContext>
    </BackgroundProvidedContext>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  transparent: { backgroundColor: "transparent" },
  center: { alignItems: "center" },
  accountRow: { paddingHorizontal: 8, borderRadius: 999 },
});
