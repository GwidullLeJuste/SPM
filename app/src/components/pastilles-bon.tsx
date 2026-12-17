/**
 * Logo du bailleur et pastille de l'intervenant (photo ou 3 lettres) côte à côte, suivis
 * d'un texte court (n° du bon, bailleur…). Fiche du bon, fenêtre d'un rendez-vous.
 */
import { StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { BulleBailleur } from "@/components/bulle-bailleur";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import type { AppUser } from "@/types/models";

type Personne = Pick<AppUser, "uid" | "displayName" | "color" | "photo">;

export function PastillesBon({
  bailleur,
  assignedTo,
  users,
  texte,
  testID,
}: {
  bailleur?: string;
  assignedTo: readonly string[];
  users: ReadonlyMap<string, Personne>;
  texte?: string;
  testID?: string;
}) {
  const { colors } = useDesign();
  return (
    <View style={styles.ligne} testID={testID}>
      {bailleur?.trim() ? (
        <BulleBailleur bailleur={bailleur} size={24} />
      ) : null}
      {assignedTo.length ? (
        <AvatarTech assignedTo={assignedTo} users={users} size={24} />
      ) : null}
      {texte ? (
        <Text
          style={[styles.texte, { color: colors.textSecondary }]}
          numberOfLines={2}
        >
          {texte}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.one + 2 },
  texte: { fontSize: Type.small, flexShrink: 1 },
});
