/**
 * Règles de chiffrage vérifiées sur les codes BPU de l'attestation
 * (remise en jeu oubliée, déplacement, heures en trop…), avec correction d'un toucher.
 */
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  appliquerControle,
  controlesCodes,
  corrigeable,
} from "@/lib/compte-rendu-auto";
import type { Bpu, ReportLine } from "@/types/models";

export function ControlesCodes({
  lignes,
  bailleur,
  bpu,
  readOnly,
  onChange,
}: {
  lignes: ReportLine[];
  bailleur: string;
  bpu: Bpu | null;
  readOnly?: boolean;
  onChange: (lignes: ReportLine[]) => void;
}) {
  const { colors } = useDesign();
  const controles = controlesCodes(lignes, bailleur, bpu);
  if (!controles.length) return null;
  return (
    <View style={styles.list} testID="controles-codes">
      {controles.map((c) => (
        <View
          key={c.id}
          style={[styles.item, { backgroundColor: colors.warningSoft }]}
        >
          <View style={styles.row}>
            <Icon name={Icons.warning} size={18} color={colors.warning} />
            <Text style={[styles.text, { color: colors.text }]}>
              {c.message}
            </Text>
          </View>
          {readOnly || !corrigeable(c, lignes, bpu) ? null : (
            <Button
              title="Corriger"
              size="medium"
              variant="secondary"
              onPress={() => onChange(appliquerControle(lignes, c, bpu))}
              testID={`corriger-${c.id}`}
            />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  item: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: { flexDirection: "row", gap: Spacing.two, alignItems: "flex-start" },
  text: { flex: 1, fontSize: Type.small },
});
