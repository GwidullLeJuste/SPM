/**
 * Pastille ronde du technicien assigné (3 premières lettres du prénom, ou sa photo), en noir et
 * blanc. Personne : pastille grise claire ; collègue non lisible : pastille grise foncée.
 */
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { useDesign } from "@/hooks/use-design";
import { techsDuBon, troisLettres } from "@/lib/technicien";
import type { AppUser } from "@/types/models";

type Personne = Pick<AppUser, "uid" | "displayName" | "color" | "photo">;

export function AvatarTech({
  assignedTo,
  users,
  prefixe = "Assigné à",
  size = 36,
  testID,
}: {
  assignedTo: readonly string[];
  users: ReadonlyMap<string, Personne>;
  /** Début du libellé lu par VoiceOver (« Demandé par » pour une commande) */
  prefixe?: string;
  /** Diamètre (défaut 36 ; 20 à côté du logo du bailleur dans l'agenda) */
  size?: number;
  testID?: string;
}) {
  const { colors } = useDesign();
  const petit = size < 30;
  const rond = { width: size, height: size, borderRadius: size / 2 };
  const icone = Math.round(size / 2);
  const techs = techsDuBon(assignedTo, users);
  if (!techs.length && assignedTo.length) {
    // Technicien connecté : les collègues ne sont pas lisibles, on indique seulement que le bon est pris
    return (
      <View
        style={[styles.rond, rond, { backgroundColor: colors.textSecondary }]}
        testID={testID}
        accessibilityLabel="Assigné à un collègue"
      >
        <Icon name={Icons.person} size={icone} color={colors.background} />
      </View>
    );
  }
  if (!techs.length) {
    return (
      <View
        style={[
          styles.rond,
          rond,
          { backgroundColor: colors.backgroundSelected },
        ]}
        testID={testID}
        accessibilityLabel="Non assigné"
      >
        <Icon name={Icons.person} size={icone} color={colors.textSecondary} />
      </View>
    );
  }
  // 3 lettres du prénom du premier technicien, en noir et blanc (pas de couleur par personne)
  const texte = troisLettres(techs[0].displayName);
  const label = `${prefixe} ${techs.map((t) => t.displayName).join(", ")}`;
  if (techs[0].photo) {
    return (
      <PhotoRonde
        uri={techs[0].photo}
        contour={colors.surFond === colors.text ? colors.separator : "#FFFFFF"}
        epais={petit ? 1.5 : 2}
        size={size}
        testID={testID}
        accessibilityLabel={label}
      />
    );
  }
  return (
    <View
      style={[
        styles.rond,
        rond,
        { backgroundColor: colors.primary },
        petit && { borderWidth: 1.5, borderColor: colors.onPrimary },
      ]}
      testID={testID}
      accessible
      accessibilityLabel={label}
    >
      <Text
        style={[
          styles.texte,
          {
            color: colors.onPrimary,
            fontSize: petit ? Math.round(size * 0.55) : 11,
          },
        ]}
      >
        {petit ? texte.slice(0, 1) : texte}
      </Text>
    </View>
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
  texte: { fontWeight: "800" },
});
