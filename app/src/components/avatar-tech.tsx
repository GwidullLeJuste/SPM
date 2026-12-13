/**
 * Pastille ronde aux couleurs du technicien assigné (initiale), à gauche d'une ligne de bon.
 * Plusieurs techniciens : couleur du premier, initiales de chacun. Personne : pastille grise claire ;
 * collègue non lisible (technicien connecté) : pastille grise foncée.
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { useDesign } from "@/hooks/use-design";
import { initiales, techsDuBon } from "@/lib/technicien";
import type { AppUser } from "@/types/models";

type Personne = Pick<AppUser, "uid" | "displayName" | "color">;

export function AvatarTech({
  assignedTo,
  users,
  prefixe = "Assigné à",
  testID,
}: {
  assignedTo: readonly string[];
  users: ReadonlyMap<string, Personne>;
  /** Début du libellé lu par VoiceOver (« Demandé par » pour une commande) */
  prefixe?: string;
  testID?: string;
}) {
  const { colors } = useDesign();
  const techs = techsDuBon(assignedTo, users);
  if (!techs.length && assignedTo.length) {
    // Technicien connecté : les collègues ne sont pas lisibles, on indique seulement que le bon est pris
    return (
      <View
        style={[styles.rond, { backgroundColor: colors.textSecondary }]}
        testID={testID}
        accessibilityLabel="Assigné à un collègue"
      >
        <Icon name={Icons.person} size={18} color={colors.background} />
      </View>
    );
  }
  if (!techs.length) {
    return (
      <View
        style={[styles.rond, { backgroundColor: colors.backgroundSelected }]}
        testID={testID}
        accessibilityLabel="Non assigné"
      >
        <Icon name={Icons.person} size={18} color={colors.textSecondary} />
      </View>
    );
  }
  const texte =
    techs.length === 1
      ? initiales(techs[0].displayName)
      : techs
          .slice(0, 2)
          .map((t) => t.displayName.trim()[0]?.toUpperCase() ?? "")
          .join("");
  const couleur = techs.find((t) => t.color)?.color ?? colors.primary;
  const second = techs.length > 1 ? techs[1].color : undefined;
  return (
    <View
      style={[
        styles.rond,
        { backgroundColor: couleur },
        second ? { borderWidth: 3, borderColor: second } : null,
      ]}
      testID={testID}
      accessibilityLabel={`${prefixe} ${techs.map((t) => t.displayName).join(", ")}`}
    >
      <Text style={styles.texte}>{texte}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rond: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  texte: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
