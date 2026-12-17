/**
 * Mon compte (tout le monde) : photo de profil, mot de passe, adresse mail.
 * Le mot de passe n'est jamais vu par personne ; l'adresse ne change qu'après le clic sur le lien
 * de confirmation envoyé à la nouvelle adresse.
 */
import { Stack } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { PhotoProfil } from "@/components/photo-profil";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { emailChange, emailValide, erreurNouveauMotDePasse } from "@/lib/compte";
import { libelleCompte } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { changerEmail, changerMotDePasse } from "@/services/compte";

export default function MonCompteScreen() {
  const { user } = useAuth();
  const { colors } = useDesign();
  if (!user) return null;
  return (
    <Screen keyboardAvoiding testID="mon-compte">
      <Stack.Screen options={{ title: "Mon compte" }} />
      <Card style={styles.carte}>
        <PhotoProfil user={user} />
        <Text style={[styles.nom, { color: colors.text }]}>
          {user.displayName}
        </Text>
        <Text style={[styles.meta, styles.centre, { color: colors.textSecondary }]}>
          {libelleCompte(user)} · {user.email}
        </Text>
      </Card>
      <MotDePasse />
      <AdresseMail actuelle={user.email} />
    </Screen>
  );
}

function MotDePasse() {
  const { colors } = useDesign();
  const [ancien, setAncien] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirme, setConfirme] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pret = !!(ancien && nouveau && confirme);

  const valider = async () => {
    const e = erreurNouveauMotDePasse(nouveau, confirme, ancien);
    setErreur(e);
    if (e) return;
    setBusy(true);
    try {
      await changerMotDePasse(nouveau, ancien);
      setAncien("");
      setNouveau("");
      setConfirme("");
      showToast("Mot de passe changé");
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.carte}>
      <SectionTitle title="Mot de passe" />
      <TextField
        label="Mot de passe actuel"
        value={ancien}
        onChangeText={setAncien}
        secureTextEntry
        secureToggle
        autoCapitalize="none"
        autoComplete="current-password"
        testID="mdp-actuel"
      />
      <TextField
        label="Nouveau mot de passe"
        value={nouveau}
        onChangeText={setNouveau}
        secureTextEntry
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        hint="8 caractères au moins, avec une lettre et un chiffre."
        testID="mdp-nouveau"
      />
      <TextField
        label="Nouveau mot de passe, encore une fois"
        value={confirme}
        onChangeText={setConfirme}
        secureTextEntry
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        error={erreur}
        onSubmitEditing={valider}
        testID="mdp-confirme"
      />
      <Button
        title="Changer le mot de passe"
        icon={Icons.key}
        loading={busy}
        disabled={!pret || busy}
        onPress={valider}
        testID="changer-mdp"
      />
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Mot de passe oublié ? Sur l&apos;écran de connexion, « Mot de passe
        oublié » envoie un lien à votre adresse mail. Sinon, un administrateur peut vous
        donner un mot de passe temporaire.
      </Text>
    </Card>
  );
}

function AdresseMail({ actuelle }: { actuelle: string }) {
  const { colors } = useDesign();
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoyeA, setEnvoyeA] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valider = async () => {
    if (!emailValide(email)) return setErreur("Adresse e-mail invalide.");
    if (!emailChange(actuelle, email))
      return setErreur("C'est déjà votre adresse.");
    setErreur(null);
    setBusy(true);
    try {
      await changerEmail(email, mdp);
      setEnvoyeA(email.trim().toLowerCase());
      setEmail("");
      setMdp("");
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.carte}>
      <SectionTitle title="Adresse mail" />
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Elle sert à vous connecter et à recevoir le lien si vous oubliez votre
        mot de passe.
      </Text>
      <TextField
        label="Nouvelle adresse mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="email-nouveau"
      />
      <TextField
        label="Mot de passe actuel"
        value={mdp}
        onChangeText={setMdp}
        secureTextEntry
        secureToggle
        autoCapitalize="none"
        autoComplete="current-password"
        error={erreur}
        onSubmitEditing={valider}
        testID="email-mdp"
      />
      <Button
        title="Changer l'adresse"
        icon={Icons.mail}
        variant="secondary"
        loading={busy}
        disabled={!email || !mdp || busy}
        onPress={valider}
        testID="changer-email"
      />
      {envoyeA ? (
        <Text style={[styles.info, { color: colors.success }]} testID="email-envoye">
          Un lien de confirmation est parti à {envoyeA}. Ouvrez-le : votre
          adresse changera à ce moment-là, et vous vous reconnecterez avec la
          nouvelle.
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three },
  nom: { fontSize: Type.body + 2, fontWeight: "700", textAlign: "center" },
  meta: { fontSize: Type.small, lineHeight: 20 },
  centre: { textAlign: "center", marginTop: -Spacing.two },
  info: { fontSize: Type.small, lineHeight: 20, fontWeight: "600" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
