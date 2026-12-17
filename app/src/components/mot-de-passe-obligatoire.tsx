/**
 * Connexion avec un mot de passe temporaire donné par un administrateur : la personne choisit le sien
 * avant d'utiliser l'appli. Rien d'autre n'est accessible tant que ce n'est pas fait.
 */
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { erreurNouveauMotDePasse } from "@/lib/compte";
import { showToast } from "@/lib/toast";
import { changerMotDePasse } from "@/services/compte";

export function MotDePasseObligatoire() {
  const { user, refresh, signOut } = useAuth();
  const { colors } = useDesign();
  const [nouveau, setNouveau] = useState("");
  const [confirme, setConfirme] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valider = async () => {
    const e = erreurNouveauMotDePasse(nouveau, confirme);
    setErreur(e);
    if (e) return;
    setBusy(true);
    try {
      await changerMotDePasse(nouveau, undefined, true);
      await refresh();
      showToast("Mot de passe enregistré");
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAvoiding testID="mdp-obligatoire">
      <Card style={styles.carte}>
        <Text style={[styles.titre, { color: colors.text }]}>
          Bonjour {user?.displayName}, choisissez votre mot de passe
        </Text>
        <Text style={[styles.texte, { color: colors.textSecondary }]}>
          Vous vous êtes connecté avec un mot de passe temporaire. Choisissez
          le vôtre : vous seul le connaîtrez.
        </Text>
        <TextField
          label="Nouveau mot de passe"
          value={nouveau}
          onChangeText={setNouveau}
          secureTextEntry
          secureToggle
          autoCapitalize="none"
          autoComplete="new-password"
          hint="8 caractères au moins, avec une lettre et un chiffre."
          testID="obligatoire-nouveau"
        />
        <TextField
          label="Encore une fois"
          value={confirme}
          onChangeText={setConfirme}
          secureTextEntry
          secureToggle
          autoCapitalize="none"
          autoComplete="new-password"
          error={erreur}
          onSubmitEditing={valider}
          testID="obligatoire-confirme"
        />
        <Button
          title="Enregistrer et continuer"
          icon={Icons.check}
          fullWidth
          loading={busy}
          disabled={!nouveau || !confirme || busy}
          onPress={valider}
          testID="obligatoire-valider"
        />
        <Button
          title="Se déconnecter"
          icon={Icons.logout}
          variant="secondary"
          fullWidth
          onPress={() => void signOut()}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three, marginTop: Spacing.six },
  titre: { fontSize: Type.body + 4, fontWeight: "700" },
  texte: { fontSize: Type.body, lineHeight: 22 },
});
