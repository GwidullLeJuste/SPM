/**
 * « À finir » sous Ma journée : une ligne par chose qui reste (attestations, devis, factures
 * à se faire rembourser), avec une seule action en pilule. Seules les lignes non vides sont
 * montrées. Et `LigneSecondaire` : petite ligne discrète en bas d'écran (« Saisir un bon reçu »).
 */
import { StyleSheet, Text, View } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, OmbreSurFond, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

type ChoseAFinir = {
  id: string;
  titre: string;
  /** Précision sous le titre (ex. « dont 1 pas commencée ») */
  detail?: string;
  nombre: number;
  /** Texte de la pilule (« Faire », « Finir », « Voir ») */
  action: string;
  onPress: () => void;
  /** Chiffre en rouge (en retard, urgent) ; sinon couleur du texte */
  urgent?: boolean;
  testID?: string;
};

export function AFinir({
  choses,
  titre = "À finir",
  vide,
  testID = "a-finir",
}: {
  choses: ChoseAFinir[];
  /** Titre du bloc (« À finir », « À traiter ») */
  titre?: string;
  /** Phrase montrée quand il n'y a rien (sinon le bloc disparaît) */
  vide?: string;
  testID?: string;
}) {
  const { colors, fondImage } = useDesign();
  const surface = useSurface({ variant: "card" });
  const visibles = choses.filter((c) => c.nombre > 0);
  if (!visibles.length && !vide) return null;
  return (
    <View style={styles.bloc} testID={testID}>
      <Text
        style={[
          styles.titre,
          { color: colors.surFond },
          fondImage && OmbreSurFond,
        ]}
        accessibilityRole="header"
      >
        {titre}
      </Text>
      {!visibles.length ? (
        <Text style={[styles.libelle, { color: colors.textSecondary }]}>
          {vide}
        </Text>
      ) : null}
      {visibles.length ? (
        <View style={[surface.style, styles.groupe]}>
          {surface.layers}
          {visibles.map((c, i) => (
            <PressableScale
              key={c.id}
              onPress={c.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${c.titre} : ${c.nombre}. ${c.action}`}
              pressedScale={0.99}
              style={({ pressed, hovered }) => [
                styles.ligne,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.separator,
                },
                (pressed || hovered) && {
                  backgroundColor: colors.backgroundSelected,
                },
              ]}
              testID={c.testID ?? `a-finir-${c.id}`}
            >
              <Text
                style={[
                  styles.nombre,
                  { color: c.urgent ? colors.danger : colors.text },
                ]}
                accessibilityElementsHidden
              >
                {c.nombre}
              </Text>
              <View style={styles.textes}>
                <Text style={[styles.libelle, { color: colors.text }]}>
                  {c.titre}
                </Text>
                {c.detail ? (
                  <Text
                    style={[styles.detail, { color: colors.textSecondary }]}
                  >
                    {c.detail}
                  </Text>
                ) : null}
              </View>
              <View
                style={[styles.pilule, { backgroundColor: colors.primarySoft }]}
              >
                <Text style={[styles.piluleTexte, { color: colors.primary }]}>
                  {c.action}
                </Text>
              </View>
            </PressableScale>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Ligne discrète en bas de l'accueil : icône, texte accent, chevron */
export function LigneSecondaire({
  titre,
  icon,
  onPress,
  testID,
}: {
  titre: string;
  icon: IconName;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useDesign();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={titre}
      style={({ pressed, hovered }) => [
        styles.secondaire,
        (pressed || hovered) && { backgroundColor: colors.backgroundSelected },
      ]}
      testID={testID}
    >
      <Icon name={icon} size={20} color={colors.primary} />
      <Text style={[styles.secondaireTexte, { color: colors.primary }]}>
        {titre}
      </Text>
      <Icon name={Icons.chevronRight} size={16} color={colors.textSecondary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: Spacing.two },
  titre: { fontSize: Type.section, fontWeight: "800" },
  groupe: { overflow: "hidden" },
  ligne: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  nombre: {
    minWidth: 28,
    fontSize: Type.header,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  textes: { flex: 1, gap: 2 },
  libelle: { fontSize: Type.body, fontWeight: "600" },
  detail: { fontSize: Type.small },
  pilule: {
    minHeight: 40,
    minWidth: 72,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    alignItems: "center",
    justifyContent: "center",
  },
  piluleTexte: { fontSize: Type.body, fontWeight: "700" },
  secondaire: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.medium,
  },
  secondaireTexte: { flex: 1, fontSize: Type.body, fontWeight: "600" },
});
