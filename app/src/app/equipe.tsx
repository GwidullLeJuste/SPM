/**
 * Équipe (administrateurs seulement) : les comptes de l'entreprise, création d'un compte (mail pour
 * choisir son mot de passe), mot de passe temporaire pour qui a perdu le sien, renvoi de
 * l'invitation, désactivation de quelqu'un qui part. Personne ne voit jamais un vrai mot de passe.
 */
import * as Clipboard from "expo-clipboard";
import { Stack, router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useUsers } from "@/hooks/use-collection";
import { useDesign, useTexteSurFond } from "@/hooks/use-design";
import { askChoice } from "@/lib/choices";
import { emailValide } from "@/lib/compte";
import { libelleCompte } from "@/lib/format";
import { showToast } from "@/lib/toast";
import { donnerMotDePasseTemporaire } from "@/services/compte";
import { inviteUser, resendInvite, updateUser } from "@/services/users";
import type { AppUser, Role } from "@/types/models";

const ROLES_CREATION = [
  { value: "ouvrier", label: "Technicien" },
  { value: "secretaire", label: "Secrétaire" },
  { value: "admin", label: "Patron" },
] as const satisfies readonly { value: Role; label: string }[];

export default function EquipeScreen() {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const texteFond = useTexteSurFond();
  const patron = role === "admin";
  const { data: users } = useUsers(patron);
  const [creer, setCreer] = useState(false);
  const [temporaire, setTemporaire] = useState<{
    nom: string;
    mdp: string;
  } | null>(null);

  if (!patron) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Équipe" }} />
        <Card accent="danger">
          <Text style={{ color: colors.text, fontSize: Type.body }}>
            Cet écran est réservé aux administrateurs.
          </Text>
        </Card>
        <Button
          title="Retour"
          variant="secondary"
          onPress={() => router.back()}
        />
      </Screen>
    );
  }

  const parUid = new Map((users ?? []).map((u) => [u.uid, u]));
  const liste = [...(users ?? [])].sort(
    (a, b) => Number(b.active !== false) - Number(a.active !== false),
  );

  const lancer = async (p: Promise<unknown>, ok: string) => {
    try {
      await p;
      showToast(ok);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Réessayez.");
    }
  };

  const temporaireDe = (u: AppUser) =>
    askChoice({
      title: `Mot de passe temporaire pour ${u.displayName}`,
      message:
        "Son mot de passe actuel ne marchera plus. Vous lui donnerez le temporaire ; à sa connexion, l'appli lui fera choisir le sien.",
      choices: [
        {
          label: "Créer le mot de passe temporaire",
          icon: Icons.key,
          testID: "confirmer-temporaire",
          run: () =>
            void donnerMotDePasseTemporaire(u.uid)
              .then((mdp) => setTemporaire({ nom: u.displayName, mdp }))
              .catch((e: unknown) =>
                showToast(e instanceof Error ? e.message : "Réessayez."),
              ),
        },
      ],
    });

  /** Attestation et suite du travail depuis l'Apple Watch, avec les droits du compte */
  const optionMontre = (u: AppUser) => ({
    label: u.montreComplete ? "Retirer l'option Apple Watch" : "Activer l'option Apple Watch",
    icon: Icons.montre,
    testID: "action-montre",
    run: () =>
      void lancer(
        updateUser({ uid: u.uid, montreComplete: !u.montreComplete }),
        u.montreComplete ? "Apple Watch retirée" : "Apple Watch activée",
      ),
  });

  const actions = (u: AppUser) => {
    const moi = u.uid === user?.uid;
    const actif = u.active !== false;
    askChoice({
      title: u.displayName,
      message: `${libelleCompte(u)} · ${u.email}`,
      choices: moi
        ? [
            {
              label: "Mon compte (photo, mot de passe, adresse)",
              icon: Icons.person,
              run: () => router.push("/mon-compte"),
            },
            optionMontre(u),
          ]
        : [
            ...(actif
              ? [
                  {
                    label: "Mot de passe temporaire",
                    icon: Icons.key,
                    testID: "action-temporaire",
                    run: () => temporaireDe(u),
                  },
                  {
                    label: "Renvoyer le mail d'invitation",
                    icon: Icons.mail,
                    run: () =>
                      void lancer(resendInvite(u.uid), "Invitation renvoyée"),
                  },
                  optionMontre(u),
                ]
              : []),
            {
              label: actif ? "Désactiver le compte" : "Réactiver le compte",
              icon: actif ? Icons.lock : Icons.check,
              run: () =>
                void lancer(
                  updateUser({ uid: u.uid, active: !actif }),
                  actif ? "Compte désactivé" : "Compte réactivé",
                ),
            },
          ],
    });
  };

  return (
    <Screen testID="equipe">
      <Stack.Screen options={{ title: "Équipe" }} />
      <Text style={[styles.intro, texteFond]}>
        Touchez une personne pour lui donner un mot de passe temporaire,
        renvoyer son invitation, activer l&apos;Apple Watch ou désactiver son
        compte.
      </Text>
      <Card style={styles.liste}>
        {liste.map((u, i) => (
          <ListRow
            key={u.uid}
            title={
              u.uid === user?.uid ? `${u.displayName} (vous)` : u.displayName
            }
            subtitle={`${libelleCompte(u)}${u.active === false ? " · désactivé" : u.mdpTemporaire ? " · mot de passe temporaire" : ""}${u.montreComplete ? " · Apple Watch" : ""}`}
            left={<AvatarTech assignedTo={[u.uid]} users={parUid} prefixe="" />}
            chevron
            separator={i < liste.length - 1}
            onPress={() => actions(u)}
            style={u.active === false ? styles.inactif : undefined}
            testID={`equipe-${u.uid}`}
          />
        ))}
      </Card>
      <Button
        title="Créer un compte"
        icon={Icons.add}
        fullWidth
        onPress={() => setCreer(true)}
        testID="creer-compte"
      />
      <CreerCompte visible={creer} onClose={() => setCreer(false)} />
      <Sheet
        visible={temporaire !== null}
        onClose={() => setTemporaire(null)}
        title="Mot de passe temporaire"
      >
        <Text style={[styles.intro, { color: colors.text }]}>
          Donnez ce mot de passe à {temporaire?.nom}. Il ne sera plus affiché. À
          sa connexion, l&apos;appli lui demandera d&apos;en choisir un.
        </Text>
        <Text
          style={[
            styles.mdp,
            { color: colors.text, borderColor: colors.border },
          ]}
          selectable
          testID="mdp-temporaire"
        >
          {temporaire?.mdp}
        </Text>
        <Button
          title="Copier"
          icon={Icons.copy}
          variant="secondary"
          fullWidth
          onPress={() =>
            void Clipboard.setStringAsync(temporaire?.mdp ?? "").then(() =>
              showToast("Copié"),
            )
          }
        />
        <Button title="Fermer" fullWidth onPress={() => setTemporaire(null)} />
      </Sheet>
    </Screen>
  );
}

function CreerCompte({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useDesign();
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [tel, setTel] = useState("");
  const [role, setRole] = useState<Role>("ouvrier");
  const [erreur, setErreur] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fermer = () => {
    setNom("");
    setEmail("");
    setTel("");
    setRole("ouvrier");
    setErreur(null);
    onClose();
  };

  const valider = async () => {
    if (nom.trim().length < 2) return setErreur("Saisissez le prénom.");
    if (!emailValide(email)) return setErreur("Adresse e-mail invalide.");
    setErreur(null);
    setBusy(true);
    try {
      await inviteUser({
        displayName: nom.trim(),
        email: email.trim().toLowerCase(),
        role,
        ...(tel.trim() ? { phone: tel.trim() } : {}),
      });
      showToast(
        `Compte créé : ${nom.trim()} reçoit un mail pour choisir son mot de passe`,
      );
      fermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={busy ? () => undefined : fermer}
      title="Créer un compte"
    >
      <TextField
        label="Prénom (affiché dans l'appli)"
        value={nom}
        onChangeText={setNom}
        testID="creer-nom"
      />
      <TextField
        label="Adresse mail personnelle"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        testID="creer-email"
      />
      <TextField
        label="Téléphone (facultatif)"
        value={tel}
        onChangeText={setTel}
        keyboardType="phone-pad"
      />
      <View style={styles.role}>
        <Text style={[styles.label, { color: colors.text }]}>Rôle</Text>
        <SegmentedControl
          options={ROLES_CREATION}
          value={role}
          onChange={setRole}
          accessibilityLabel="Rôle"
        />
      </View>
      {erreur ? (
        <Text style={[styles.erreur, { color: colors.danger }]}>{erreur}</Text>
      ) : null}
      <Button
        title="Créer et envoyer le mail"
        icon={Icons.mail}
        fullWidth
        loading={busy}
        onPress={valider}
        testID="creer-valider"
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: Type.body, lineHeight: 22 },
  liste: { paddingVertical: 0 },
  inactif: { opacity: 0.5 },
  mdp: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 3,
    textAlign: "center",
    paddingVertical: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
    fontVariant: ["tabular-nums"],
  },
  role: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
  erreur: { fontSize: Type.small, fontWeight: "600" },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
