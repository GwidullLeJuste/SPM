/**
 * Ligne d'un bon de travaux, lisible sans l'ouvrir : n° de bon, locataire (ou endroit des
 * parties communes), résidence et ville, objet ; les infos (bailleur, date…) suivent le n°.
 */
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AvecBailleur, BulleBailleur } from "@/components/bulle-bailleur";
import { StatutMot } from "@/components/statut-mot";
import { Icon, Icons } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { bonRef, objetCourt, quiOuOu } from "@/lib/bonLabels";
import type { StatutVisuel } from "@/lib/statut-visuel";
import type { WorkOrder } from "@/types/models";

type MarqueBon = {
  label: string;
  tone: "danger" | "warning" | "primary" | "success";
};

type Props = {
  wo: WorkOrder;
  /** Avatar du technicien à gauche */
  left?: ReactNode;
  /** Boutons à droite (PDF…) */
  right?: ReactNode;
  /** Mention en couleur à côté du n° (« Urgence », « 12 j de retard »…) */
  marque?: MarqueBon | null;
  /** Texte avant le n° (heure du rendez-vous…) */
  avant?: string;
  /** Infos en gris après le n° (bailleur, date, statut, techniciens…) */
  infos?: string;
  /** État écrit en entier à droite du locataire (« À planifier », « Validé ») */
  statut?: StatutVisuel;
  /** Flèche › à droite (défaut : oui) */
  chevron?: boolean;
  onPress: () => void;
  testID?: string;
};

export function LigneBon({ wo, left, testID, ...props }: Props) {
  return (
    <LigneCarte
      {...props}
      numero={bonRef(wo)}
      urgent={!!wo.urgence}
      qui={quiOuOu(wo)}
      ou={[wo.residence, wo.adresse?.ville].filter(Boolean).join(" · ")}
      objet={objetCourt(wo.objet, 90)}
      testID={testID}
      left={
        left ? (
          <AvecBailleur
            left={left}
            bailleur={wo.bailleur}
            testID={testID ? `${testID}-bailleur` : undefined}
          />
        ) : wo.bailleur?.trim() ? (
          // Pas d'intervenant à montrer : le logo du bailleur seul
          <BulleBailleur
            bailleur={wo.bailleur}
            testID={testID ? `${testID}-bailleur` : undefined}
          />
        ) : null
      }
    />
  );
}

/**
 * Mise en page commune des lignes de Documents (bons, attestations, devis) : n° en couleur
 * et infos grises, puis qui (gras), où, objet (gris). `left` : pastilles déjà composées.
 */
export function LigneCarte({
  numero,
  urgent = false,
  qui,
  ou,
  objet,
  left,
  right,
  marque,
  avant,
  infos,
  statut,
  chevron = true,
  onPress,
  testID,
}: Omit<Props, "wo"> & {
  numero: string;
  /** N° en rouge (urgence) au lieu de la couleur principale */
  urgent?: boolean;
  qui: string;
  ou?: string;
  objet?: string;
}) {
  const { colors, isGlass } = useDesign();
  const bouton = (
    <PressableScale
      testID={testID}
      onPress={onPress}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[
        avant,
        numero,
        marque?.label,
        qui,
        statut?.libelle,
        ou,
        objet,
        infos,
      ]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed, hovered }) => [
        styles.row,
        right ? styles.sansDroite : null,
        (pressed || hovered) && {
          backgroundColor: isGlass
            ? colors.glassStrong
            : colors.backgroundSelected,
        },
      ]}
    >
      {left}
      <View style={styles.texts}>
        <Text
          numberOfLines={1}
          style={[
            styles.numero,
            { color: urgent ? colors.danger : colors.primary },
          ]}
        >
          {avant ? <Text style={{ color: colors.text }}>{avant}</Text> : null}
          {numero}
          {marque ? (
            <Text
              style={{ color: colors[marque.tone] }}
            >{`  ${marque.label}`}</Text>
          ) : null}
          {infos ? (
            <Text style={[styles.infos, { color: colors.textSecondary }]}>
              {`  ·  ${infos}`}
            </Text>
          ) : null}
        </Text>
        <View style={styles.ligneQui}>
          <Text
            style={[styles.qui, styles.flex, { color: colors.text }]}
            numberOfLines={1}
          >
            {qui}
          </Text>
          {statut ? (
            <StatutMot
              statut={statut}
              testID={testID ? `${testID}-statut` : undefined}
            />
          ) : null}
        </View>
        {ou ? (
          <Text style={[styles.ou, { color: colors.text }]} numberOfLines={1}>
            {ou}
          </Text>
        ) : null}
        {objet ? (
          <Text
            style={[styles.objet, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {objet}
          </Text>
        ) : null}
      </View>
      {chevron && !right ? (
        <Icon
          name={Icons.chevronRight}
          size={16}
          color={colors.textSecondary}
        />
      ) : null}
    </PressableScale>
  );
  // Boutons à droite (PDF…) posés à côté du bouton de la ligne, jamais dedans :
  // un bouton dans un bouton ne répond pas bien sur iPhone
  if (!right) return bouton;
  return (
    <View style={styles.ligneActions}>
      {bouton}
      <View style={styles.actions}>{right}</View>
      {chevron ? (
        <View style={styles.actions}>
          <Icon
            name={Icons.chevronRight}
            size={16}
            color={colors.textSecondary}
          />
        </View>
      ) : null}
    </View>
  );
}

// Ligne compacte : n° + infos, locataire, résidence · ville, objet — chacun sur une seule ligne
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
  },
  texts: { flex: 1, gap: 0 },
  ligneActions: { flexDirection: "row", alignItems: "center" },
  sansDroite: { flex: 1, paddingRight: 4 },
  actions: { paddingRight: Spacing.three - 4 },
  numero: {
    fontSize: Type.caption,
    lineHeight: 18,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  // Locataire en texte courant ; lieu et objet en 15 (jamais sous 15 pour une info utile)
  qui: { fontSize: Type.body, lineHeight: 22, fontWeight: "700" },
  ligneQui: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  ou: { fontSize: Type.small, lineHeight: 20, fontWeight: "600" },
  objet: { fontSize: Type.small, lineHeight: 20 },
  infos: { fontSize: Type.caption, fontWeight: "400" },
});
