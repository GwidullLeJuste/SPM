/**
 * Retour chez le client (SAV, reste à faire) : choisir le bon déjà passé. Les bons dont
 * l'attestation dit « Il reste à faire » sont en tête ; la recherche trouve tous les autres.
 */
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LigneBon } from "@/components/ligne-bon";
import { StatutIcone } from "@/components/statut-icone";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useAllWorkOrders, useReports } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { formatDateShortFr } from "@/lib/format";
import { bonsPourSav, type BonSav } from "@/lib/sav";
import { statutBon } from "@/lib/statut-visuel";

export function ChoisirBonSav({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (b: BonSav) => void;
}) {
  const { colors } = useDesign();
  const [q, setQ] = useState("");
  const { data: bons } = useAllWorkOrders(visible);
  const { data: reports } = useReports();
  const liste = useMemo(
    () => bonsPourSav(bons ?? [], reports ?? [], q).slice(0, 60),
    [bons, reports, q],
  );
  const groupes = [
    { titre: "Il reste à faire", items: liste.filter((b) => b.resteAFaire) },
    {
      titre: "Interventions passées",
      items: liste.filter((b) => !b.resteAFaire),
    },
  ];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Retour chez le client"
      plein
    >
      <View style={styles.corps} testID="choisir-bon-sav">
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          Choisissez le bon de la première intervention : le retour est ajouté à
          l&apos;agenda sans effacer le premier rendez-vous, et la nouvelle
          attestation se range sur ce bon.
        </Text>
        <SearchField
          value={q}
          onChangeText={setQ}
          onClear={() => setQ("")}
          placeholder="N° de bon, locataire, résidence, ville…"
        />
        {bons && !liste.length ? (
          <EmptyState
            icon={Icons.documents}
            title="Aucun bon"
            message={
              q.trim()
                ? "Aucun bon pour cette recherche."
                : "Aucune intervention passée."
            }
          />
        ) : null}
        {groupes.map((g) =>
          g.items.length ? (
            <View key={g.titre} style={styles.groupe}>
              <Text style={[styles.titre, { color: colors.textSecondary }]}>
                {g.titre}
              </Text>
              <ListGroup>
                {g.items.map((b) => (
                  <LigneBon
                    key={b.wo.id}
                    wo={b.wo}
                    marque={
                      b.resteAFaire
                        ? { label: "Reste à faire", tone: "warning" }
                        : null
                    }
                    infos={
                      b.resteAFaire ??
                      (b.wo.rdv
                        ? `Passé le ${formatDateShortFr(b.wo.rdv.start)}`
                        : b.wo.bailleur)
                    }
                    right={<StatutIcone statut={statutBon(b.wo.status)} />}
                    onPress={() => {
                      setQ("");
                      onPick(b);
                    }}
                    testID={`sav-bon-${b.wo.id}`}
                  />
                ))}
              </ListGroup>
            </View>
          ) : null,
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  corps: { gap: Spacing.three, paddingBottom: Spacing.three },
  aide: { fontSize: Type.body, lineHeight: 22 },
  groupe: { gap: Spacing.two },
  titre: {
    fontSize: Type.caption,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
