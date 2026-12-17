/**
 * « + Bon » dans l'Agenda : choisir un bon déjà enregistré et pas encore fait,
 * trié par secteur puis résidence, pour lui donner un rendez-vous.
 */
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { bonRef, locataireLabel, objetCourt } from "@/lib/bonLabels";
import { groupBons } from "@/lib/bonPicker";
import { isOverdue, daysLate } from "@/lib/dates";
import { formatDateShortFr, formatTime, statusLabel } from "@/lib/format";
import type { WorkOrder } from "@/types/models";

export function BonPicker({
  visible,
  onClose,
  bons,
  onPick,
  onNew,
}: {
  visible: boolean;
  onClose: () => void;
  bons: WorkOrder[];
  onPick: (wo: WorkOrder) => void;
  /** « Saisir un nouveau bon » (bon pas encore dans la base) */
  onNew?: () => void;
}) {
  const { colors } = useDesign();
  const [q, setQ] = useState("");
  const [sansRdv, setSansRdv] = useState(true);
  const groups = useMemo(
    () => groupBons(bons, { q, sansRdv }),
    [bons, q, sansRdv],
  );
  const total = groups.reduce((n, g) => n + g.count, 0);

  return (
    <Sheet visible={visible} onClose={onClose} title="Choisir un bon" plein>
      <View style={styles.body} testID="bon-picker">
        {/* En haut : le bon n'est souvent pas encore dans la base */}
        {onNew ? (
          <Button
            title="Saisir un nouveau bon"
            icon={Icons.add}
            variant="secondary"
            onPress={onNew}
            testID="picker-nouveau"
          />
        ) : null}
        <SearchField
          value={q}
          onChangeText={setQ}
          onClear={() => setQ("")}
          placeholder="N°, résidence, locataire, ville…"
        />
        <Select
          label="Afficher"
          value={sansRdv ? "sans" : "tous"}
          options={[
            { value: "sans", label: "Bons sans rendez-vous" },
            { value: "tous", label: "Tous les bons à faire" },
          ]}
          onChange={(v) => setSansRdv(v === "sans")}
          testID="filtre-bons"
        />
        {total === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            {q
              ? "Aucun bon ne correspond."
              : sansRdv
                ? "Tous les bons à faire ont déjà un rendez-vous."
                : "Aucun bon à faire."}
          </Text>
        ) : null}
        {groups.map((g) => (
          <View key={g.ville} style={styles.group}>
            <Text
              style={[styles.ville, { color: colors.textSecondary }]}
              accessibilityRole="header"
            >
              {g.ville.toUpperCase()} · {g.count} bon{g.count > 1 ? "s" : ""}
            </Text>
            {g.residences.map((r) => (
              <View key={r.residence} style={styles.residence}>
                <Text style={[styles.resName, { color: colors.text }]}>
                  {r.residence}
                </Text>
                <ListGroup>
                  {r.bons.map((wo) => (
                    <ListRow
                      key={wo.id}
                      title={`${locataireLabel(wo)} · ${bonRef(wo)}`}
                      subtitle={[
                        objetCourt(wo.objet),
                        wo.rdv
                          ? `RDV ${formatDateShortFr(wo.rdv.start)} à ${formatTime(wo.rdv.start)}`
                          : wo.dateEcheance
                            ? `Avant le ${formatDateShortFr(wo.dateEcheance)}${wo.status === "devis_a_faire" ? ` · ${statusLabel(wo.status)}` : ""}`
                            : statusLabel(wo.status),
                      ].join("\n")}
                      right={
                        isOverdue(wo) ? (
                          <Badge label={`+${daysLate(wo)} j`} tone="danger" />
                        ) : undefined
                      }
                      onPress={() => onPick(wo)}
                      testID={`choisir-${wo.id}`}
                    />
                  ))}
                </ListGroup>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  empty: {
    fontSize: Type.body,
    textAlign: "center",
    paddingVertical: Spacing.three,
  },
  group: { gap: Spacing.two },
  ville: { fontSize: Type.small, fontWeight: "700", letterSpacing: 0.5 },
  residence: { gap: Spacing.one },
  resName: { fontSize: Type.body, fontWeight: "700" },
});
