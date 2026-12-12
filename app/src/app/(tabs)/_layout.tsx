import { Tabs, BottomTabBarHeightCallbackContext, type BottomTabBarProps, type BottomTabHeaderProps } from 'expo-router/js-tabs';
import { use, useEffect, useState } from 'react';
import { Alert, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { CalendarLinkSheet } from '@/components/calendar-link-sheet';
import { AppBackground, BackgroundProvidedContext } from '@/components/ui/app-background';
import { AppHeader } from '@/components/ui/app-header';
import { Icon, Icons, type IconName } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { ListRow } from '@/components/ui/list-row';
import { SettingsSheet } from '@/components/ui/settings-sheet';
import { Sidebar, TabBar, type TabItem } from '@/components/ui/tab-bar';
import { Motion } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useDesign } from '@/hooks/use-design';
import { useLayoutFormat } from '@/hooks/use-layout-format';
import { useReduceMotion } from '@/hooks/use-reduce-motion';

/** Onglets : icône au trait + libellé court. */
const TAB_ICONS: Record<string, IconName> = {
  index: Icons.home,
  calendrier: Icons.calendar,
  documents: Icons.documents,
  annuaire: Icons.directory,
};

const ROLE_LABELS = { admin: 'Administrateur', ouvrier: 'Ouvrier', secretaire: 'Secrétaire' } as const;

function confirmSignOut(signOut: () => Promise<void>) {
  const run = () => {
    signOut().catch((e: unknown) => {
      const message = e instanceof Error ? e.message : 'Déconnexion impossible.';
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert('Erreur', message);
    });
  };
  if (Platform.OS === 'web') {
    if (window.confirm('Voulez-vous vous déconnecter ?')) run();
    return;
  }
  Alert.alert('Déconnexion', 'Voulez-vous vous déconnecter ?', [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Se déconnecter', style: 'destructive', onPress: run },
  ]);
}

function tabItems({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps): TabItem[] {
  return state.routes.flatMap((route, index) => {
    const { options } = descriptors[route.key];
    // Onglet masqué (href: null → display: 'none'), ex. Accueil pour un non-admin
    if ((options.tabBarItemStyle as { display?: string } | undefined)?.display === 'none') return [];
    const focused = index === state.index;
    const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
    return [{
      key: route.key,
      label,
      icon: TAB_ICONS[route.name] ?? Icons.home,
      focused,
      accessibilityLabel: options.tabBarAccessibilityLabel,
      testID: options.tabBarButtonTestID,
      onPress: () => {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!focused && !event.defaultPrevented) navigateToTab(route.key);
      },
      onLongPress: () => {
        emitter.emit({ type: 'tabLongPress', target: route.key });
      },
    }];
  });
}

/** Barre d'onglets : flottante en bas (mobile) ou barre latérale (ordinateur). */
function AppTabBar({ props, onAccount }: { props: BottomTabBarProps; onAccount: () => void }) {
  const format = useLayoutFormat();
  const setHeight = use(BottomTabBarHeightCallbackContext);
  const { user } = useAuth();
  const items = tabItems(props);

  useEffect(() => {
    if (format !== 'mobile') setHeight?.(0);
  }, [format, setHeight]);

  if (format === 'mobile') return <TabBar items={items} onHeight={(h) => setHeight?.(h)} />;

  const compact = format === 'desktop-compact';
  return (
    <Sidebar
      items={items}
      compact={compact}
      footer={
        compact ? (
          <View style={styles.center}>
            <IconButton icon={Icons.account} accessibilityLabel="Compte et affichage" onPress={onAccount} />
          </View>
        ) : (
          <ListRow
            title={user?.displayName || 'Compte'}
            subtitle="Compte et affichage"
            left={<Icon name={Icons.account} size={28} />}
            onPress={onAccount}
            chevron={false}
            style={styles.accountRow}
          />
        )
      }
    />
  );
}

function TabHeader({ options, route, onAccount }: BottomTabHeaderProps & { onAccount: () => void }) {
  const { colors } = useDesign();
  const desktop = useLayoutFormat() !== 'mobile';
  const title = typeof options.title === 'string' ? options.title : route.name;
  return (
    <AppHeader
      title={title}
      right={
        <>
          {options.headerRight?.({ tintColor: colors.primary, canGoBack: false })}
          {desktop ? null : (
            <IconButton icon={Icons.account} accessibilityLabel="Compte et affichage" onPress={onAccount} testID="account-button" />
          )}
        </>
      }
    />
  );
}

/** Changement d'onglet : fondu + léger glissement (aucun si « Réduire les animations »). */
const sceneInterpolator = ({ current }: { current: { progress: Animated.Value } }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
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

export default function TabsLayout() {
  const { isAdmin, user, role, signOut } = useAuth();
  const format = useLayoutFormat();
  const reduceMotion = useReduceMotion();
  const [accountOpen, setAccountOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const desktop = format !== 'mobile';
  const openAccount = () => setAccountOpen(true);

  return (
    <BackgroundProvidedContext value={desktop}>
      <View style={styles.flex}>
        {desktop ? <AppBackground /> : null}
        <Tabs
          tabBar={(props) => <AppTabBar props={props} onAccount={openAccount} />}
          screenOptions={{
            headerTransparent: true,
            header: (props) => <TabHeader {...props} onAccount={openAccount} />,
            tabBarPosition: desktop ? 'left' : 'bottom',
            sceneStyle: desktop ? styles.transparent : undefined,
            ...(reduceMotion
              ? { animation: 'none' as const }
              : {
                  sceneStyleInterpolator: sceneInterpolator,
                  transitionSpec: {
                    animation: 'timing' as const,
                    config: { duration: Motion.duration.normal, easing: Easing.bezier(...Motion.bezier) },
                  },
                }),
          }}>
          {/* Accueil (retards, du jour, à planifier) : réservé aux admins ; les autres arrivent sur l'Agenda */}
          <Tabs.Screen name="index" options={{ title: 'Accueil', href: isAdmin || role === 'secretaire' ? undefined : null }} />
          <Tabs.Screen name="calendrier" options={{ title: 'Agenda' }} />
          <Tabs.Screen
            name="documents"
            options={{
              title: 'Documents',
              tabBarLabel: 'Docs',
              tabBarAccessibilityLabel: 'Attestations et devis',
            }}
          />
          <Tabs.Screen name="annuaire" options={{ title: 'Annuaire' }} />
        </Tabs>
        <SettingsSheet
          visible={accountOpen}
          onClose={() => setAccountOpen(false)}
          userName={user?.displayName}
          userEmail={user?.email}
          roleLabel={role ? ROLE_LABELS[role] : undefined}
          onCalendar={() => {
            setAccountOpen(false);
            setCalendarOpen(true);
          }}
          onSignOut={() => {
            setAccountOpen(false);
            confirmSignOut(signOut);
          }}
        />
        <CalendarLinkSheet visible={calendarOpen} onClose={() => setCalendarOpen(false)} />
      </View>
    </BackgroundProvidedContext>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  transparent: { backgroundColor: 'transparent' },
  center: { alignItems: 'center' },
  accountRow: { paddingHorizontal: 8, borderRadius: 999 },
});
