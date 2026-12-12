import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, Icons } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { authErrorMessage } from '@/services/auth';

export default function LoginScreen() {
  const theme = useTheme();
  const { signIn, sendPasswordReset, error: sessionError, clearError } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const shownError = error ?? sessionError;
  const busy = submitting || resetting;

  async function handleSignIn() {
    if (busy) return;
    setError(null);
    setInfo(null);
    clearError();
    setSubmitting(true);
    try {
      await signIn(email, password);
      // La navigation vers les onglets est faite par le garde du layout racine.
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset() {
    if (busy) return;
    setError(null);
    setInfo(null);
    clearError();
    setResetting(true);
    try {
      await sendPasswordReset(email);
      setInfo(
        `Si un compte existe pour ${email.trim()}, un e-mail de réinitialisation vient d'être envoyé. Pensez à vérifier les courriers indésirables.`,
      );
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setResetting(false);
    }
  }

  return (
    <Screen keyboardAvoiding edges={['top', 'bottom']} contentStyle={styles.content}>
      <View style={styles.brand} accessibilityRole="header">
        <View style={styles.logo}>
          <Text style={styles.logoText}>SPM</Text>
        </View>
        <Text style={[styles.title, { color: theme.text }]}>SPM Bons</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Bons de travaux, attestations et devis
        </Text>
      </View>

      <Card style={styles.form}>
        <TextField
          label="Adresse e-mail"
          value={email}
          onChangeText={setEmail}
          placeholder="prenom.nom@exemple.fr"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          inputMode="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
          editable={!busy}
        />
        <TextField
          ref={passwordRef}
          label="Mot de passe"
          value={password}
          onChangeText={setPassword}
          secureToggle
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleSignIn}
          editable={!busy}
        />

        {shownError ? (
          <View
            style={[styles.message, { backgroundColor: theme.dangerSoft }]}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive">
            <Icon name={Icons.warning} size={22} color={theme.danger} />
            <Text style={[styles.messageText, { color: theme.danger }]}>{shownError}</Text>
          </View>
        ) : null}
        {info ? (
          <View
            style={[styles.message, { backgroundColor: theme.successSoft }]}
            accessibilityLiveRegion="polite">
            <Icon name={Icons.success} size={22} color={theme.success} />
            <Text style={[styles.messageText, { color: theme.success }]}>{info}</Text>
          </View>
        ) : null}

        <Button title="Se connecter" onPress={handleSignIn} loading={submitting} disabled={busy} fullWidth />
        <Button
          title="Mot de passe oublié ?"
          variant="ghost"
          size="medium"
          onPress={handleReset}
          loading={resetting}
          disabled={busy}
          accessibilityHint="Envoie un lien de réinitialisation à l'adresse e-mail saisie"
          fullWidth
        />
      </Card>

      <Text style={[styles.footer, { color: theme.textSecondary }]}>
        Pas de compte ? Demandez une invitation à l&apos;administrateur.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', maxWidth: 480, gap: Spacing.four },
  brand: { alignItems: 'center', gap: Spacing.two },
  logo: {
    width: 96,
    height: 96,
    borderRadius: Radius.large + 8,
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#ffffff', fontSize: 34, fontWeight: '800', letterSpacing: 2 },
  title: { fontSize: 30, fontWeight: '700' },
  subtitle: { fontSize: 16, textAlign: 'center' },
  form: { gap: Spacing.three, padding: Spacing.four },
  message: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
  messageText: { flex: 1, fontSize: 15, fontWeight: '600' },
  footer: { textAlign: 'center', fontSize: 14 },
});
