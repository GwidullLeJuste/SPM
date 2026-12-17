/**
 * Interventions sans bon de travaux (accueil du patron et des secrétaires) : toutes les
 * interventions dont le bon n'est pas encore arrivé, faites ou pas encore faites.
 * Un champ texte filtre la liste (locataire, résidence, adresse, téléphone…).
 * Toucher une ligne : associer le bon reçu ; l'œil : voir l'intervention.
 * Le texte d'aide en haut de la fiche le rappelle.
 */
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Spacing } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { normalizeSearch } from "@/lib/annuaire";
import { formatDateShortFr, formatTime } from "@/lib/format";
import type { WorkOrder } from "@/types/models";

/** Statuts où l'intervention est faite */
const FAITE: WorkOrder["status"][] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
];

export const interventionFaite = (w: WorkOrder) => FAITE.includes(w.status);

/**
 * Interventions encore sans bon (hors annulées) : d'abord celles pas encore faites,
 * puis celles faites, chacune de la plus ancienne à la plus récente.
 */
export function urgencesSansBon(bons: readonly WorkOrder[]): WorkOrder[] {
  return bons
    .filter((w) => w.urgence && w.status !== "annule")
    .sort(
      (a, b) =>
        Number(interventionFaite(a)) - Number(interventionFaite(b)) ||
        a.createdAt - b.createdAt,
    );
}

/** Filtre par mots (tous présents) sur locataire, résidence, adresse, téléphone, objet… */
export function filtrerSansBon(
  liste: readonly WorkOrder[],
  recherche: string,
): WorkOrder[] {
  const mots = normalizeSearch(recherche).split(/\s+/).filter(Boolean);
  if (!mots.length) return [...liste];
  return liste.filter((w) => {
    const t = normalizeSearch(
      [
        w.locataire?.nom,
        w.locataire?.telephone?.replace(/\s/g, ""),
        w.residence,
        w.endroit,
        w.adresse.rue,
        w.adresse.ville,
        w.bailleur,
        w.objet,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return mots.every((m) => t.includes(m));
  });
}

const etat = (w: WorkOrder) =>
  interventionFaite(w)
    ? "Faite"
    : w.rdv
      ? `Prévue le ${formatDateShortFr(new Date(w.rdv.start))} à ${formatTime(w.rdv.start)}`
      : "Pas encore programmée";

export function UrgencesSansBon({
  urgences,
  avant,
}: {
  urgences: WorkOrder[];
  /** À appeler avant d'ouvrir un écran (fermer la fiche) */
  avant?: () => void;
}) {
  const { colors } = useDesign();
  const [rech, setRech] = useState("");
  if (!urgences.length)
    return (
      <Text style={{ color: colors.textSecondary }}>
        Aucune intervention en attente de bon.
      </Text>
    );
  const liste = filtrerSansBon(urgences, rech);
  return (
    <View style={styles.wrap}>
      <SearchField
        value={rech}
        onChangeText={setRech}
        onClear={() => setRech("")}
        placeholder="Nom, résidence, adresse, tél.…"
        testID="recherche-sans-bon"
      />
      <Text style={{ color: colors.textSecondary }}>
        Toucher une intervention pour lui associer le bon reçu.
      </Text>
      {liste.length ? (
        <ListGroup>
          {liste.map((w, i) => {
            const faite = interventionFaite(w);
            return (
              <ListRow
                key={w.id}
                icon={faite ? Icons.check : Icons.calendar}
                iconTone={faite ? "success" : "primary"}
                title={
                  [
                    w.locataire?.nom,
                    w.residence || w.adresse.rue,
                    w.adresse.ville,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Intervention"
                }
                subtitle={[`${etat(w)} · ${w.bailleur}`, w.objet]
                  .filter(Boolean)
                  .join("\n")}
                subtitleLines={3}
                accessibilityHint="Associer le bon de travaux reçu"
                right={
                  <IconButton
                    icon={Icons.eye}
                    accessibilityLabel="Voir l'intervention"
                    variant="plain"
                    onPress={() => {
                      avant?.();
                      router.push({
                        pathname: "/bon/[id]",
                        params: { id: w.id },
                      });
                    }}
                    testID={`voir-urgence-${w.id}`}
                  />
                }
                separator={i < liste.length - 1}
                onPress={() => {
                  avant?.();
                  router.push({
                    pathname: "/bon/nouveau",
                    params: { urgenceId: w.id },
                  });
                }}
                testID={`urgence-sans-bon-${w.id}`}
              />
            );
          })}
        </ListGroup>
      ) : (
        <Text style={{ color: colors.textSecondary }}>Aucun résultat.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
});
