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
import { techsDuBon, texteSur, troisLettres } from "@/lib/technicien";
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
  const texteTaille = 11;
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
  // 3 lettres du prénom du premier technicien ; un 2e technicien colore le contour
  const texte = troisLettres(techs[0].displayName);
  const couleur = techs.find((t) => t.color)?.color ?? colors.primary;
  const second = techs.length > 1 ? techs[1].color : undefined;
  const label = `${prefixe} ${techs.map((t) => t.displayName).join(", ")}`;
  if (techs[0].photo) {
    return (
      <PhotoRonde
        uri={techs[0].photo}
        // Petite (posée sur une bulle de couleur) : contour blanc pour ressortir
        contour={
          petit ? "#FFFFFF" : (second ?? techs[0].color ?? colors.primary)
        }
        epais={petit ? 1.5 : second ? 3 : 2}
        size={size}
        testID={testID}
        accessibilityLabel={label}
      />
    );
  }
  if (petit) {
    // Petite pastille (à côté du logo du bailleur) : initiale sur fond plein, contour blanc
    // pour ressortir sur une bulle de la même couleur
    return (
      <View
        style={[styles.rond, rond, styles.petit, { backgroundColor: couleur }]}
        testID={testID}
        accessible
        accessibilityLabel={label}
      >
        <Text
          style={[
            styles.texte,
            { color: texteSur(couleur), fontSize: Math.round(size * 0.55) },
          ]}
        >
          {texte.slice(0, 1)}
        </Text>
      </View>
    );
  }
  return (
    <Pastille
      couleur={couleur}
      size={size}
      style={second ? { borderWidth: 3, borderColor: second } : null}
      testID={testID}
      accessibilityLabel={label}
    >
      {(fg) => (
        <Text style={[styles.texte, { color: fg, fontSize: texteTaille }]}>
          {texte}
        </Text>
      )}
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
  petit: { borderWidth: 1.5, borderColor: "#FFFFFF" },
});
