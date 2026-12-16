/**
 * Pastille ronde aux couleurs du technicien assigné (3 lettres du prénom), à gauche d'une ligne de bon.
 * 3 premières lettres du prénom. Plusieurs techniciens : le premier, contour à la couleur du 2e. Personne : pastille grise claire ;
 * collègue non lisible (technicien connecté) : pastille grise foncée.
 * Avec une photo de profil : la photo remplace les lettres, dans un cercle à la couleur de la
 * personne (ou du 2e technicien).
 */
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { Pastille } from "@/components/ui/pastille";
import { useDesign } from "@/hooks/use-design";
import { techsDuBon, troisLettres } from "@/lib/technicien";
import type { AppUser } from "@/types/models";

type Personne = Pick<AppUser, "uid" | "displayName" | "color" | "photo">;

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
  const label = `${prefixe} ${techs.map((t) => t.displayName).join(", ")}`;
  if (techs[0].photo) {
    return (
      <PhotoRonde
        uri={techs[0].photo}
        contour={second ?? techs[0].color ?? colors.primary}
        epais={second ? 3 : 2}
        size={36}
        testID={testID}
        accessibilityLabel={label}
      />
    );
  }
  return (
    <Pastille
      couleur={couleur}
      size={36}
      style={second ? { borderWidth: 3, borderColor: second } : null}
      testID={testID}
      accessibilityLabel={label}
    >
      {(fg) => <Text style={[styles.texte, { color: fg }]}>{texte}</Text>}
    </Pastille>
  );
}

/** Photo de profil ronde, entourée de la couleur de la personne. */
export function PhotoRonde({
  uri,
  contour,
  epais = 2,
  size,
  testID,
  accessibilityLabel,
}: {
  uri: string;
  contour: string;
  epais?: number;
  size: number;
  testID?: string;
  accessibilityLabel?: string;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: epais,
        borderColor: contour,
        padding: 1,
        overflow: "hidden",
      }}
    >
      <Image
        source={{ uri }}
        style={{ flex: 1, borderRadius: size / 2 }}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={150}
      />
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
  texte: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
});
