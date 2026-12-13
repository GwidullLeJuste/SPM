/**
 * Ligne d'un bon de travaux, lisible sans l'ouvrir : n° de bon, locataire (ou endroit des
 * parties communes), résidence et ville, objet ; puis une ligne d'infos facultative.
 */
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { bonRef, objetCourt, quiOuOu } from "@/lib/bonLabels";
import type { WorkOrder } from "@/types/models";

export type MarqueBon = {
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
  /** Dernière ligne en gris (bailleur, date, statut, techniciens…) */
  infos?: string;
  onPress: () => void;
  testID?: string;
};

export function LigneBon({
  wo,
  left,
  right,
  marque,
  avant,
  infos,
  onPress,
  testID,
}: Props) {
  const { colors, isGlass } = useDesign();
  const numero = bonRef(wo);
  const qui = quiOuOu(wo);
  const ou = [wo.residence, wo.adresse?.ville].filter(Boolean).join(" · ");
  const objet = objetCourt(wo.objet, 90);
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      pressedScale={0.985}
      accessibilityRole="button"
      accessibilityLabel={[avant, numero, marque?.label, qui, ou, objet, infos]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed, hovered }) => [
        styles.row,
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
          style={[
            styles.numero,
            { color: wo.urgence ? colors.danger : colors.primary },
          ]}
        >
          {avant ? <Text style={{ color: colors.text }}>{avant}</Text> : null}
          {numero}
          {marque ? (
            <Text
              style={{ color: colors[marque.tone] }}
            >{`  ${marque.label}`}</Text>
          ) : null}
        </Text>
        <Text style={[styles.qui, { color: colors.text }]}>{qui}</Text>
        {ou ? (
          <Text style={[styles.ou, { color: colors.text }]}>{ou}</Text>
        ) : null}
        {objet ? (
          <Text
            style={[styles.objet, { color: colors.textSecondary }]}
            numberOfLines={3}
          >
            {objet}
          </Text>
        ) : null}
        {infos ? (
          <Text
            style={[styles.infos, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {infos}
          </Text>
        ) : null}
      </View>
      {right}
      <Icon name={Icons.chevronRight} size={16} color={colors.textSecondary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  texts: { flex: 1, gap: 2 },
  numero: { fontSize: Type.small, fontWeight: "700", letterSpacing: 0.2 },
  qui: { fontSize: Type.body, fontWeight: "700" },
  ou: { fontSize: Type.small, fontWeight: "600" },
  objet: { fontSize: Type.small, lineHeight: 20 },
  infos: { fontSize: Type.caption, marginTop: 2 },
});
