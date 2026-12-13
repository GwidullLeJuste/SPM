/**
 * Pastille ronde aux couleurs du technicien assigné (3 lettres du prénom), à gauche d'une ligne de bon.
 * 3 premières lettres du prénom. Plusieurs techniciens : le premier, contour à la couleur du 2e. Personne : pastille grise claire ;
 * collègue non lisible (technicien connecté) : pastille grise foncée.
 */
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { Pastille } from "@/components/ui/pastille";
import { useDesign } from "@/hooks/use-design";
import { techsDuBon, troisLettres } from "@/lib/technicien";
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
  // 3 lettres du prénom du premier technicien ; un 2e technicien colore le contour
  const texte = troisLettres(techs[0].displayName);
  const couleur = techs.find((t) => t.color)?.color ?? colors.primary;
  const second = techs.length > 1 ? techs[1].color : undefined;
  return (
    <Pastille
      couleur={couleur}
      size={36}
      style={second ? { borderWidth: 3, borderColor: second } : null}
      testID={testID}
      accessibilityLabel={`${prefixe} ${techs.map((t) => t.displayName).join(", ")}`}
    >
      {(fg) => <Text style={[styles.texte, { color: fg }]}>{texte}</Text>}
    </Pastille>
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
  texte: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
});
