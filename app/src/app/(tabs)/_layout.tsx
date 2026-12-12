import { Tabs } from 'expo-router/js-tabs';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, Icons } from '@/components/ui/icon';
import { MinTouchSize, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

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

function HeaderUser() {
  const { user, signOut } = useAuth();
  const theme = useTheme();
  return (
    <View style={styles.headerRight}>
      <Text style={[styles.userName, { color: theme.textSecondary }]} numberOfLines={1}>
        {user?.displayName ?? ''}
      </Text>
      <Pressable
        onPress={() => confirmSignOut(signOut)}
        accessibilityRole="button"
        accessibilityLabel="Se déconnecter"
        hitSlop={8}
        style={({ pressed }) => [styles.logout, pressed && { opacity: 0.6 }]}>
        <Icon name={Icons.logout} size={24} color={theme.primary} />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const { isAdmin } = useAuth();
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerRight: () => <HeaderUser />,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ color, size }) => <Icon name={Icons.home} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="calendrier"
        options={{
          title: 'Calendrier',
          tabBarIcon: ({ color, size }) => <Icon name={Icons.calendar} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="documents"
        options={{
          title: 'Attestations & Devis',
          tabBarLabel: 'Documents',
          tabBarAccessibilityLabel: 'Attestations et devis',
          tabBarIcon: ({ color, size }) => <Icon name={Icons.documents} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="annuaire"
        options={{
          title: 'Annuaire',
          tabBarIcon: ({ color, size }) => <Icon name={Icons.directory} color={color} size={size} />,
        }}
      />
      {/* Onglet Admin : retiré du navigateur (et de la barre) si l'utilisateur n'est pas admin */}
      <Tabs.Protected guard={isAdmin}>
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Admin',
            tabBarIcon: ({ color, size }) => <Icon name={Icons.admin} color={color} size={size} />,
          }}
        />
      </Tabs.Protected>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginRight: Spacing.two,
    maxWidth: 220,
  },
  userName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  logout: { width: MinTouchSize - 8, height: MinTouchSize - 8, alignItems: 'center', justifyContent: 'center' },
});
