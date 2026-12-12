import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LoadingView } from '@/components/ui/loading-view';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { useColorScheme } from '@/hooks/use-color-scheme';

function navigationTheme(dark: boolean) {
  const base = dark ? DarkTheme : DefaultTheme;
  const c = dark ? Colors.dark : Colors.light;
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

function RootNavigator() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingView message="Connexion…" />;

  const signedIn = user !== null;

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      {/* Écrans réservés aux utilisateurs connectés ; sinon redirection vers /login */}
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="bon/nouveau"
          options={{ title: 'Nouveau bon', presentation: 'modal' }}
        />
        <Stack.Screen name="bon/[id]" options={{ title: 'Bon de travaux' }} />
        <Stack.Screen
          name="document/nouveau"
          options={{ title: 'Nouveau document', presentation: 'modal' }}
        />
        <Stack.Screen name="document/[id]" options={{ title: 'Document' }} />
        <Stack.Screen name="contact/[id]" options={{ title: 'Fiche' }} />
      </Stack.Protected>

      {/* Connecté sur /login → l'écran disparaît et on revient sur (tabs) */}
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const dark = colorScheme === 'dark';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme(dark)}>
        <AuthProvider>
          <RootNavigator />
          <StatusBar style={dark ? 'light' : 'dark'} />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
