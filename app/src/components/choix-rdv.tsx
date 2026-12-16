/**
 * Rendez-vous d'une commande : l'intervention choisie sur une ligne avec « Changer » ;
 * sinon un champ de recherche (n° de bon, locataire, résidence) et les interventions
 * trouvées juste en dessous.
 */
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { chercherLiens } from "@/lib/choix-rdv";
import { cleLien } from "@/lib/commandes";
import type { PlanningLien } from "@/types/models";

type Props = {
  /** Intervention choisie */
  value: PlanningLien | null;
  /** Interventions proposées (prochaines d'abord) */
  options: readonly PlanningLien[];
  onChange: (l: PlanningLien) => void;
  /** Recherche ouverte alors qu'une intervention est déjà choisie (« Changer ») */
  ouvert: boolean;
  onOuvrir: (o: boolean) => void;
  /** Rouge : on a essayé d'enregistrer sans intervention */
  erreur?: boolean;
};

export function ChoixRdv({
  value,
  options,
  onChange,
  ouvert,
  onOuvrir,
  erreur,
}: Props) {
  const { colors } = useDesign();
  const [recherche, setRecherche] = useState("");

  if (value && !ouvert)
    return (
      <View style={styles.fixe}>
        <Text
          style={[styles.info, styles.flex, { color: colors.text }]}
          testID="commande-rdv-fixe"
        >
          Rendez-vous : {value.libelle}
        </Text>
        <Button
          title="Changer"
          variant="ghost"
          size="medium"
          onPress={() => onOuvrir(true)}
          testID="commande-rdv-changer"
        />
      </View>
    );

  const liste =
    value && !options.some((o) => cleLien(o) === cleLien(value))
      ? [value, ...options]
      : options;
  const { resultats, total } = chercherLiens(liste, recherche);
  const choisir = (l: PlanningLien) => {
    onChange(l);
    setRecherche("");
    onOuvrir(false);
  };

  return (
    <View style={styles.groupe} testID="commande-rdv">
      <View style={styles.entete}>
        <Text
          style={[
            styles.label,
            styles.flex,
            { color: erreur ? colors.danger : colors.text },
          ]}
        >
          Rendez-vous du planning
        </Text>
        {value ? (
          <Button
            title="Annuler"
            variant="ghost"
            size="medium"
            onPress={() => {
              setRecherche("");
              onOuvrir(false);
            }}
            testID="commande-rdv-annuler"
          />
        ) : null}
      </View>
      <SearchField
        value={recherche}
        onChangeText={setRecherche}
        placeholder="N° de bon, locataire, résidence…"
        autoFocus={!!value}
        testID="commande-rdv-recherche"
      />
      {resultats.length ? (
        <ListGroup>
          {resultats.map((l) => (
            <ListRow
              key={cleLien(l)}
              title={l.reference || l.libelle}
              subtitle={l.reference ? l.libelle : undefined}
              icon={l.type === "bon" ? Icons.enCours : Icons.retour}
              chevron={false}
              onPress={() => choisir(l)}
              testID={`commande-rdv-${l.id}`}
            />
          ))}
        </ListGroup>
      ) : null}
      <Text
        style={[
          styles.aide,
          { color: erreur ? colors.danger : colors.textSecondary },
        ]}
      >
        {erreur
          ? "Obligatoire : la commande est pour quelle intervention ?"
          : !recherche.trim()
            ? total > resultats.length
              ? `Les ${resultats.length} prochaines interventions sur ${total} : tapez pour en trouver une autre.`
              : "L'intervention pour laquelle on commande."
            : total
              ? total > resultats.length
                ? `${total} interventions : précisez la recherche.`
                : `${total} intervention${total > 1 ? "s" : ""}`
              : "Aucune intervention trouvée (bons des 30 derniers jours et des 60 prochains)."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: Spacing.two },
  entete: { flexDirection: "row", alignItems: "center" },
  fixe: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  info: { fontSize: Type.body, lineHeight: 24 },
  label: { fontSize: Type.body, fontWeight: "600" },
  aide: { fontSize: Type.small, lineHeight: 20 },
});
