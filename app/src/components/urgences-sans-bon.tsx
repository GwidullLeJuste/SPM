/**
 * Urgences dont le bon de travaux n'est pas encore arrivé (accueil du patron et des
 * secrétaires). Toucher une urgence : associer le bon reçu ; l'œil : voir l'urgence.
 */
import { router } from "expo-router";
import { Text } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { useDesign } from "@/hooks/use-design";
import { formatDateShortFr } from "@/lib/format";
import type { WorkOrder } from "@/types/models";

/** Urgences encore sans bon (hors annulées), les plus anciennes d'abord */
export function urgencesSansBon(bons: readonly WorkOrder[]): WorkOrder[] {
  return bons
    .filter((w) => w.urgence && w.status !== "annule")
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function UrgencesSansBon({
  urgences,
  avant,
}: {
  urgences: WorkOrder[];
  /** À appeler avant d'ouvrir un écran (fermer la fiche) */
  avant?: () => void;
}) {
  const { colors } = useDesign();
  if (!urgences.length)
    return (
      <Text style={{ color: colors.textSecondary }}>
        Aucune urgence en attente de bon.
      </Text>
    );
  return (
    <ListGroup>
      {urgences.map((w, i) => (
        <ListRow
          key={w.id}
          icon={Icons.urgent}
          iconTone="danger"
          title={[w.residence, w.adresse.ville].filter(Boolean).join(" · ")}
          subtitle={[
            `Urgence du ${formatDateShortFr(new Date(w.createdAt))} · ${w.bailleur}`,
            w.objet,
            "Toucher pour associer le bon reçu",
          ]
            .filter(Boolean)
            .join("\n")}
          subtitleLines={3}
          right={
            <IconButton
              icon={Icons.eye}
              accessibilityLabel="Voir l'urgence"
              variant="plain"
              onPress={() => {
                avant?.();
                router.push({ pathname: "/bon/[id]", params: { id: w.id } });
              }}
              testID={`voir-urgence-${w.id}`}
            />
          }
          separator={i < urgences.length - 1}
          onPress={() => {
            avant?.();
            router.push({
              pathname: "/bon/nouveau",
              params: { urgenceId: w.id },
            });
          }}
          testID={`urgence-sans-bon-${w.id}`}
        />
      ))}
    </ListGroup>
  );
}
