/**
 * Encadré « Accès » d'un rendez-vous : codes de la résidence et du logement, notes d'accès
 * (fiches de l'annuaire). Rien n'est affiché s'il n'y a ni code ni note.
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { accesDuBon } from "@/lib/acces";
import type { Contact, WorkOrder } from "@/types/models";

type Props = {
  wo: Pick<
    WorkOrder,
    "id" | "residence" | "bailleur" | "adresse" | "locataire"
  >;
  contacts: Contact[] | null | undefined;
};

export function AccesBon({ wo, contacts }: Props) {
  const { colors } = useDesign();
  if (!contacts?.length) return null;
  const { codes, notes } = accesDuBon(wo, contacts);
  if (!codes.length && !notes.length) return null;
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: colors.warning + "1F",
          borderColor: colors.warning + "66",
        },
      ]}
      accessibilityLabel={`Accès : ${[...codes.map((k) => `${k.label} ${k.code}`), ...notes].join(", ")}`}
      testID={`acces-${wo.id}`}
    >
      <View style={styles.tete}>
        <Icon name={Icons.key} size={18} color={colors.text} />
        <Text style={[styles.titre, { color: colors.text }]}>Accès</Text>
      </View>
      {codes.length ? (
        <View style={styles.codes}>
          {codes.map((k) => (
            <View key={k.code} style={styles.code}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {k.label}
              </Text>
              <Text style={[styles.valeur, { color: colors.text }]} selectable>
                {k.code}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {notes.map((n) => (
        <Text key={n} style={[styles.note, { color: colors.text }]}>
          {n}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  tete: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "800" },
  codes: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.three },
  code: { gap: 2 },
  label: { fontSize: Type.caption, fontWeight: "600" },
  valeur: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 1,
    fontVariant: ["tabular-nums"],
  },
  note: { fontSize: Type.body, lineHeight: 22 },
});
