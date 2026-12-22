import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";

import { PhotoRonde } from "@/components/avatar-tech";
import { MaCouleur } from "@/components/couleurs-equipe";
import { Pastille } from "@/components/ui/pastille";
import { troisLettres } from "@/lib/technicien";
import { Deroulant } from "@/components/ui/deroulant";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { FONDS, FOND_IDS, Spacing, Type } from "@/constants/theme";
import { useAppStyle } from "@/hooks/use-app-style";
import { useDesign } from "@/hooks/use-design";
import { useQuandChange } from "@/hooks/use-quand-change";
import { connecterMontre } from "@/lib/montre-connexion";
import { showToast } from "@/lib/toast";
import { montre } from "@/montre";
import { authErrorMessage, confirmerMotDePasse } from "@/services/auth";

type SettingsSheetProps = {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  /** Ex. « Administrateur » */
  roleLabel?: string;
  /** Affiche « Se déconnecter » si fourni */
  onSignOut?: () => void;
  /** Choix de sa propre couleur (chacun choisit seul la sienne) */
  maCouleur?: boolean;
  /** Patron : bouton « Paramètres de l'entreprise » */
  onParametres?: () => void;
  /** Patron : bouton « Sauvegardes » (état des copies des données) */
  onSauvegardes?: () => void;
  /** Heures de travail : « Mes heures » (technicien) ou « Heures des salariés » (bureau) */
  onHeures?: { titre: string; ouvrir: () => void };
  /** « Signaler un bug ou proposer une modification » */
  onRetours?: () => void;
  /** Ludwig seul (jeton « voitPlantages ») : « Plantages de l'appli » */
  onPlantages?: () => void;
  /** Affiche « Mon planning sur mon téléphone » si fourni */
  onCalendar?: () => void;
  /** Modifications refusées par le serveur, gardées sur le téléphone (bouton si > 0) */
  refusees?: number;
  onRefusees?: () => void;
  /** Photo de profil et couleur (en-tête de la feuille) */
  photo?: string;
  couleur?: string;
  /** « Mon compte » : photo, mot de passe, adresse mail */
  onMonCompte?: () => void;
  /** Patron : « Équipe » (comptes, mots de passe temporaires) */
  onEquipe?: () => void;
};

/** Feuille « Paramètres » ouverte depuis le bouton de compte de l'en-tête : style d'affichage, déconnexion. */
export function SettingsSheet({
  visible,
  onClose,
  userName,
  userEmail,
  roleLabel,
  onSignOut,
  onCalendar,
  maCouleur,
  onParametres,
  onSauvegardes,
  onPlantages,
  refusees = 0,
  onRefusees,
  onHeures,
  onRetours,
  photo,
  couleur,
  onMonCompte,
  onEquipe,
}: SettingsSheetProps) {
  const { colors, scheme } = useDesign();
  const { verre, setVerre, fond, setFond, apparence, setApparence } =
    useAppStyle();
  const [connexion, setConnexion] = useState(false);
  const montreDispo = visible && montre.disponible();
  // Mot de passe demandé pour connecter la montre (null : pas encore demandé)
  const [mdp, setMdp] = useState<string | null>(null);
  const [mdpErreur, setMdpErreur] = useState<string | null>(null);
  const oublierMdp = () => {
    setMdp(null);
    setMdpErreur(null);
  };
  // Feuille fermée, quel que soit le chemin (« Mon compte », Retour…) : rien ne reste dans le champ
  useQuandChange(visible, oublierMdp);
  const connecter = async () => {
    if (mdp === null) return setMdp("");
    setConnexion(true);
    setMdpErreur(null);
    try {
      await confirmerMotDePasse(mdp);
    } catch (e) {
      setMdpErreur(authErrorMessage(e));
      setConnexion(false);
      return;
    }
    oublierMdp();
    try {
      await connecterMontre();
      showToast("Montre connectée");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "La montre n'a pas pu être connectée.",
      );
    } finally {
      setConnexion(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Paramètres"
    >
      {userName || userEmail ? (
        <Pressable
          style={styles.compte}
          onPress={onMonCompte}
          disabled={!onMonCompte}
          accessibilityRole={onMonCompte ? "button" : undefined}
          accessibilityLabel={onMonCompte ? "Mon compte" : undefined}
          testID="entete-compte"
        >
          {photo ? (
            <PhotoRonde
              uri={photo}
              contour={couleur ?? colors.primary}
              size={52}
            />
          ) : userName ? (
            <Pastille couleur={couleur ?? colors.primary} size={52}>
              {(fg) => (
                <Text style={[styles.lettres, { color: fg }]}>
                  {troisLettres(userName)}
                </Text>
              )}
            </Pastille>
          ) : null}
          <View style={[styles.user, styles.ligneTexte]}>
            {userName ? (
              <Text style={[styles.name, { color: colors.text }]}>
                {userName}
              </Text>
            ) : null}
            {userEmail ? (
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {userEmail}
              </Text>
            ) : null}
            {roleLabel ? (
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {roleLabel}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ) : null}

      {onMonCompte ? (
        <Button
          title="Mon compte"
          icon={Icons.person}
          variant="secondary"
          onPress={onMonCompte}
          fullWidth
          testID="ouvrir-mon-compte"
        />
      ) : null}

      {onEquipe ? (
        <Button
          title="Équipe"
          icon={Icons.key}
          variant="secondary"
          onPress={onEquipe}
          fullWidth
          testID="ouvrir-equipe"
        />
      ) : null}

      <View style={styles.group}>
        <View style={styles.ligne}>
          <Text
            style={[styles.label, styles.ligneTexte, { color: colors.text }]}
          >
            Mode sombre
          </Text>
          <Switch
            testID="sombre-switch"
            accessibilityLabel="Mode sombre"
            value={apparence === "sombre"}
            onValueChange={(sombre) =>
              setApparence(sombre ? "sombre" : "clair")
            }
            trackColor={{
              true: colors.success,
              false: colors.backgroundSelected,
            }}
            thumbColor="#FFFFFF"
            {...({
              activeThumbColor: "#FFFFFF",
              activeTrackColor: colors.success,
            } as object)}
          />
        </View>
        <View style={styles.ligne}>
          <Text
            style={[styles.label, styles.ligneTexte, { color: colors.text }]}
          >
            Effet verre
          </Text>
          <Switch
            testID="verre-switch"
            accessibilityLabel="Effet verre"
            value={verre}
            onValueChange={setVerre}
            trackColor={{
              true: colors.success,
              false: colors.backgroundSelected,
            }}
            thumbColor="#FFFFFF"
            // Web : pastille blanche comme sur iPhone (propriétés de react-native-web)
            {...({
              activeThumbColor: "#FFFFFF",
              activeTrackColor: colors.success,
            } as object)}
          />
        </View>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          L&apos;appli garde le style iOS. L&apos;effet verre rend les cartes et
          les champs translucides. Désactivez le mode sombre pour passer
          l&apos;appli en clair.
        </Text>
      </View>

      <Deroulant
        label="Couleurs de l'application"
        valeur={FONDS[fond].label}
        apercu={
          <View
            style={[
              styles.mini,
              {
                backgroundColor: FONDS[fond][scheme].background,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.miniCoeur,
                { backgroundColor: FONDS[fond][scheme].primary },
              ]}
            />
          </View>
        }
        testID="deroulant-couleurs"
      >
        <View
          style={styles.fonds}
          accessibilityRole="radiogroup"
          accessibilityLabel="Couleurs"
        >
          {FOND_IDS.map((id) => {
            const f = FONDS[id];
            const actif = fond === id;
            return (
              <Pressable
                key={id}
                testID={`fond-${id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: actif }}
                accessibilityLabel={f.label}
                onPress={() => setFond(id)}
                style={styles.fond}
              >
                <View
                  style={[
                    styles.pastille,
                    {
                      backgroundColor: f[scheme].background,
                      borderColor: actif ? colors.primary : colors.border,
                      borderWidth: actif ? 3 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.pastilleCoeur,
                      { backgroundColor: f[scheme].primary },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.fondLabel,
                    {
                      color: actif ? colors.primary : colors.textSecondary,
                      fontWeight: actif ? "700" : "500",
                    },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Deroulant>

      {maCouleur ? <MaCouleur /> : null}

      {onRefusees && refusees > 0 ? (
        <Button
          title={`Changements pas enregistrés (${refusees})`}
          icon={Icons.warning}
          variant="secondary"
          onPress={onRefusees}
          fullWidth
          testID="ouvrir-refusees"
        />
      ) : null}

      {onParametres ? (
        <Button
          title="Entreprise : coordonnées, RIB, cachet"
          icon={Icons.lock}
          variant="secondary"
          onPress={onParametres}
          fullWidth
          testID="ouvrir-parametres"
        />
      ) : null}

      {onHeures ? (
        <Button
          title={onHeures.titre}
          icon={Icons.calendar}
          variant="secondary"
          onPress={onHeures.ouvrir}
          fullWidth
          testID="ouvrir-heures"
        />
      ) : null}

      {onSauvegardes ? (
        <Button
          title="Sauvegardes des données"
          icon={Icons.success}
          variant="secondary"
          onPress={onSauvegardes}
          fullWidth
          testID="ouvrir-sauvegardes"
        />
      ) : null}

      {montreDispo ? (
        <View style={styles.group}>
          <Text style={[styles.label, { color: colors.text }]}>
            Apple Watch
          </Text>
          {mdp !== null ? (
            <TextField
              label="Votre mot de passe"
              value={mdp}
              onChangeText={setMdp}
              secureTextEntry
              secureToggle
              autoCapitalize="none"
              autoComplete="current-password"
              error={mdpErreur}
              onSubmitEditing={connecter}
              testID="mdp-montre"
            />
          ) : null}
          <Button
            title="Connecter la montre"
            icon={Icons.montre}
            variant="secondary"
            loading={connexion}
            onPress={connecter}
            fullWidth
            testID="connecter-montre"
          />
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            La montre se connecte à votre compte, puis fonctionne seule en Wi-Fi
            ou en cellulaire, même sans l&apos;iPhone.
          </Text>
        </View>
      ) : null}

      {onCalendar ? (
        <Button
          title="Mon planning sur mon téléphone"
          icon={Icons.calendar}
          variant="secondary"
          onPress={onCalendar}
          fullWidth
        />
      ) : null}

      {onRetours ? (
        <Button
          title="Signaler un bug ou proposer une modification"
          icon={Icons.bug}
          variant="secondary"
          onPress={onRetours}
          fullWidth
          testID="ouvrir-retours"
        />
      ) : null}

      {onPlantages ? (
        <Button
          title="Plantages de l'appli"
          icon={Icons.warning}
          variant="secondary"
          onPress={onPlantages}
          fullWidth
          testID="ouvrir-plantages"
        />
      ) : null}

      {onSignOut ? (
        <Button
          title="Se déconnecter"
          icon={Icons.logout}
          variant="secondary"
          onPress={onSignOut}
          fullWidth
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  mini: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  miniCoeur: { width: 10, height: 10, borderRadius: 5 },
  user: { gap: 2 },
  compte: { flexDirection: "row", alignItems: "center", gap: Spacing.three },
  lettres: { fontSize: 15, fontWeight: "800" },
  name: { fontSize: Type.body + 1, fontWeight: "700" },
  meta: { fontSize: Type.small, lineHeight: 20 },
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  ligneTexte: { flex: 1 },
  fonds: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  fond: { alignItems: "center", gap: Spacing.one, minWidth: 52 },
  pastille: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  pastilleCoeur: { width: 22, height: 22, borderRadius: 11 },
  fondLabel: { fontSize: Type.caption },
});
