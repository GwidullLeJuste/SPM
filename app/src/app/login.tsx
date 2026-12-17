import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from "react-native";

import { Appear } from "@/components/ui/appear";
import { Button } from "@/components/ui/button";
import { GlassSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { TextField } from "@/components/ui/text-field";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import {
  biometricLabel,
  forgetLogin,
  loadLogin,
  quickLoginAvailable,
  saveLogin,
  savedLoginEmail,
} from "@/lib/quick-login";
import { authErrorMessage } from "@/services/auth";
import { IS_DEMO } from "@/services/flag";

/** Comptes fictifs de la démo : un appui connecte directement (mot de passe : demo). */
const COMPTES_DEMO = [
  { nom: "Phillipe", role: "Patron", email: "phillipe@spm-demo.fr" },
  { nom: "Samantha", role: "Secrétaire", email: "samantha@spm-demo.fr" },
  { nom: "Justine", role: "Secrétaire", email: "justine@spm-demo.fr" },
  { nom: "Ludwig", role: "Technicien", email: "ludwig@spm-demo.fr" },
  { nom: "Romain", role: "Technicien", email: "romain@spm-demo.fr" },
] as const;

export default function LoginScreen() {
  const { colors: theme } = useDesign();
  const {
    signIn,
    sendPasswordReset,
    error: sessionError,
    clearError,
  } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Connexion rapide (Face ID / empreinte) : e-mail enregistré sur ce téléphone, ou null
  const [quickEmail, setQuickEmail] = useState<string | null>(null);
  const [canQuick, setCanQuick] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const ok = await quickLoginAvailable();
      const saved = ok ? await savedLoginEmail() : null;
      if (!alive) return;
      setCanQuick(ok);
      setQuickEmail(saved);
      if (saved) setEmail(saved);
    })();
    return () => {
      alive = false;
    };
  }, []);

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
      if (canQuick && quickEmail !== email.trim())
        offerQuickLogin(email, password);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  /** Après une connexion réussie : proposer d'enregistrer les identifiants pour Face ID. */
  function offerQuickLogin(mail: string, pass: string) {
    Alert.alert(
      `Se connecter avec ${biometricLabel} ?`,
      `La prochaine fois, ${biometricLabel} suffira. Vos identifiants restent dans le trousseau sécurisé de ce téléphone.`,
      [
        { text: "Plus tard", style: "cancel" },
        {
          text: "Activer",
          onPress: () => saveLogin(mail, pass).catch(() => {}),
        },
      ],
    );
  }

  async function handleQuickLogin() {
    if (busy) return;
    setError(null);
    setInfo(null);
    clearError();
    const saved = await loadLogin();
    if (!saved) return; // annulé
    setSubmitting(true);
    try {
      await signIn(saved.email, saved.password);
    } catch (e) {
      // Mot de passe changé entre-temps : on oublie l'enregistrement
      await forgetLogin();
      setQuickEmail(null);
      setEmail(saved.email);
      setError(`${authErrorMessage(e)} Saisissez votre mot de passe.`);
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
    <Screen
      keyboardAvoiding
      edges={["top", "bottom"]}
      contentStyle={styles.content}
    >
      <Appear index={0} style={styles.brand}>
        <View
          accessibilityRole="header"
          accessibilityLabel="SPM"
          style={styles.brand}
        >
          <Image
            source={require("../../assets/images/splash-icon.png")}
            style={styles.logo}
            contentFit="contain"
            accessibilityIgnoresInvertColors
          />
          <Text style={[styles.title, { color: theme.text }]}>
            Bons de travaux
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Attestations, devis et annuaire
          </Text>
        </View>
      </Appear>

      <Appear index={1}>
        <GlassSurface variant="sheet" style={styles.form}>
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
              accessibilityLiveRegion="assertive"
            >
              <Icon name={Icons.warning} size={22} color={theme.danger} />
              <Text style={[styles.messageText, { color: theme.danger }]}>
                {shownError}
              </Text>
            </View>
          ) : null}
          {info ? (
            <View
              style={[styles.message, { backgroundColor: theme.successSoft }]}
              accessibilityLiveRegion="polite"
            >
              <Icon name={Icons.success} size={22} color={theme.success} />
              <Text style={[styles.messageText, { color: theme.success }]}>
                {info}
              </Text>
            </View>
          ) : null}

          {quickEmail ? (
            <Button
              title={`Se connecter avec ${biometricLabel}`}
              icon={Icons.lock}
              onPress={handleQuickLogin}
              disabled={busy}
              fullWidth
              testID="login-biometric"
            />
          ) : null}
          <Button
            title="Se connecter"
            variant={quickEmail ? "secondary" : "primary"}
            onPress={handleSignIn}
            loading={submitting}
            disabled={busy}
            fullWidth
          />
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
        </GlassSurface>
      </Appear>

      {IS_DEMO ? (
        <Appear index={2}>
          <GlassSurface
            variant="sheet"
            style={styles.form}
            testID="comptes-demo"
          >
            <Text style={[styles.demoTitre, { color: theme.text }]}>
              Comptes de la démo
            </Text>
            <Text style={[styles.demoAide, { color: theme.textSecondary }]}>
              Touchez un compte pour vous connecter. Mot de passe : demo
            </Text>
            {COMPTES_DEMO.map((c) => (
              <Pressable
                key={c.email}
                testID={`demo-${c.nom.toLowerCase()}`}
                accessibilityRole="button"
                accessibilityLabel={`Se connecter en tant que ${c.nom}, ${c.role}`}
                disabled={busy}
                onPress={() => {
                  setEmail(c.email);
                  setPassword("demo");
                  setSubmitting(true);
                  signIn(c.email, "demo")
                    .catch((e) => setError(authErrorMessage(e)))
                    .finally(() => setSubmitting(false));
                }}
                style={({ pressed }) => [
                  styles.demoLigne,
                  { borderColor: theme.border, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.demoNom, { color: theme.text }]}>
                    {c.nom}{" "}
                    <Text
                      style={{ color: theme.textSecondary, fontWeight: "400" }}
                    >
                      · {c.role}
                    </Text>
                  </Text>
                  <Text
                    selectable
                    style={[styles.demoAide, { color: theme.primary }]}
                  >
                    {c.email}
                  </Text>
                </View>
                <Icon
                  name={Icons.chevronRight}
                  size={20}
                  color={theme.textSecondary}
                />
              </Pressable>
            ))}
          </GlassSurface>
        </Appear>
      ) : null}

      <Text style={[styles.footer, { color: theme.textSecondary }]}>
        Pas de compte ? Demandez une invitation à l&apos;administrateur.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  demoTitre: { fontSize: Type.section, fontWeight: "700" },
  demoAide: { fontSize: Type.small },
  demoNom: { fontSize: Type.body, fontWeight: "600" },
  demoLigne: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    maxWidth: 460,
    gap: Spacing.four,
  },
  brand: { alignItems: "center", gap: Spacing.one },
  // Logo (clé et « SPM » dorés), sans fond : se pose sur le fond clair ou sombre
  logo: { width: 150, height: 150 },
  title: { fontSize: Type.title, fontWeight: "700", letterSpacing: -0.3 },
  subtitle: { fontSize: Type.body, textAlign: "center" },
  form: { gap: Spacing.three, padding: Spacing.four },
  message: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
  messageText: { flex: 1, fontSize: Type.small + 1, fontWeight: "600" },
  footer: { textAlign: "center", fontSize: Type.small },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
