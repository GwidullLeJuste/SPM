/**
 * Associer un bon de travaux à une attestation ou un devis, ou en changer :
 * bons du même locataire, puis de la même résidence ; la recherche trouve tous les bons.
 */
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LigneBon } from "@/components/ligne-bon";
import { StatutIcone } from "@/components/statut-icone";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useAllWorkOrders } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { bonsPourDocument, type ProximiteBon } from "@/lib/bons-document";
import { formatDateShortFr } from "@/lib/format";
import { statutBon } from "@/lib/statut-visuel";
import type { Report, WorkOrder } from "@/types/models";

const TITRE: Record<ProximiteBon, string> = {
  locataire: "Même locataire",
  residence: "Même résidence",
  autre: "Autres bons",
};

export function ChoisirBonDocument({
  visible,
  onClose,
  report,
  actuel,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  report: Pick<Report, "locataire" | "residence">;
  /** Bon associé en ce moment */
  actuel: string | null;
  /** null : retirer le bon associé */
  onPick: (wo: WorkOrder | null) => void;
}) {
  const { colors } = useDesign();
  const [q, setQ] = useState("");
  const { data: bons } = useAllWorkOrders(visible);
  const liste = useMemo(
    () => bonsPourDocument(report, bons ?? [], q).slice(0, 60),
    [report, bons, q],
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={actuel ? "Changer de bon" : "Associer un bon"}
      plein
    >
      <View style={styles.corps} testID="choisir-bon-document">
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          Choisissez le bon de travaux de cette intervention : chez une même
          personne, chaque intervention a son propre bon.
        </Text>
        <SearchField
          value={q}
          onChangeText={setQ}
          onClear={() => setQ("")}
          placeholder="N° de bon, locataire, résidence, objet…"
        />
        {bons && !liste.length ? (
          <EmptyState
            icon={Icons.documents}
            title="Aucun bon"
            message={
              q.trim()
                ? "Aucun bon pour cette recherche."
                : "Aucun bon pour ce locataire ou cette résidence. Cherchez par n° de bon."
            }
          />
        ) : null}
        {(["locataire", "residence", "autre"] as const).map((g) => {
          const items = liste.filter((x) => x.proche === g);
          return items.length ? (
            <View key={g} style={styles.groupe}>
              <Text style={[styles.titre, { color: colors.textSecondary }]}>
                {TITRE[g]}
              </Text>
              <ListGroup>
                {items.map(({ w }) => (
                  <LigneBon
                    key={w.id}
                    wo={w}
                    marque={
                      w.id === actuel
                        ? { label: "Associé", tone: "success" }
                        : null
                    }
                    infos={[
                      w.bailleur,
                      w.dateEmission ? formatDateShortFr(w.dateEmission) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    right={<StatutIcone statut={statutBon(w.status)} />}
                    onPress={() => {
                      setQ("");
                      onPick(w);
                    }}
                    testID={`choix-bon-${w.id}`}
                  />
                ))}
              </ListGroup>
            </View>
          ) : null;
        })}
        {actuel ? (
          <Button
            title="Retirer le bon associé"
            icon={Icons.close}
            variant="secondary"
            onPress={() => onPick(null)}
            testID="retirer-bon"
          />
        ) : null}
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
