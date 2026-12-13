import { Pressable, StyleSheet, Text, View } from "react-native";

import { CouleursEquipe, MaCouleur } from "@/components/couleurs-equipe";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { FONDS, FOND_IDS, Spacing, Type } from "@/constants/theme";
import { useAppStyle, type AppStyle } from "@/hooks/use-app-style";
import { useDesign } from "@/hooks/use-design";

export type SettingsSheetProps = {
  visible: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  /** Ex. « Administrateur » */
  roleLabel?: string;
  /** Affiche « Se déconnecter » si fourni */
  onSignOut?: () => void;
  /** Patron : réglage de la couleur de chaque technicien */
  couleursEquipe?: boolean;
  /** Technicien : choix de sa propre couleur */
  maCouleur?: boolean;
  /** Patron : bouton « Paramètres de l'entreprise » */
  onParametres?: () => void;
  /** Affiche « Mon planning sur mon téléphone » si fourni */
  onCalendar?: () => void;
};

const STYLE_OPTIONS = [
  { value: "ios", label: "iOS" },
  { value: "verre", label: "Verre" },
  { value: "classique", label: "Classique" },
] as const satisfies readonly { value: AppStyle; label: string }[];

/** Feuille « Paramètres » ouverte depuis le bouton de compte de l'en-tête : style d'affichage, déconnexion. */
export function SettingsSheet({
  visible,
  onClose,
  userName,
  userEmail,
  roleLabel,
  onSignOut,
  onCalendar,
  couleursEquipe,
  maCouleur,
  onParametres,
}: SettingsSheetProps) {
  const { colors, scheme } = useDesign();
  const { style, setStyle, fond, setFond } = useAppStyle();

  return (
    <Sheet visible={visible} onClose={onClose} title="Paramètres">
      {userName || userEmail ? (
        <View style={styles.user}>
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
      ) : null}

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>
          Style d&apos;affichage
        </Text>
        <SegmentedControl
          options={STYLE_OPTIONS}
          value={style}
          onChange={setStyle}
          accessibilityLabel="Style d'affichage"
          testID="style-switch"
        />
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          iOS : comme les applis Apple. Verre : surfaces translucides. Classique
          : surfaces pleines. Le mode clair ou sombre suit le réglage du
          téléphone ou de l&apos;ordinateur.
        </Text>
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Couleurs</Text>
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
      </View>

      {couleursEquipe ? <CouleursEquipe /> : maCouleur ? <MaCouleur /> : null}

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

      {onCalendar ? (
        <Button
          title="Mon planning sur mon téléphone"
          icon={Icons.calendar}
          variant="secondary"
          onPress={onCalendar}
          fullWidth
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
  user: { gap: 2 },
  name: { fontSize: Type.body + 1, fontWeight: "700" },
  meta: { fontSize: Type.small, lineHeight: 20 },
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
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
