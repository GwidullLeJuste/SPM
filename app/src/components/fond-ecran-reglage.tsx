/** Paramètres → « Fond d'écran » : choix du fond, photo de l'appareil, mode clair ou sombre. */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { RecadrerFond } from "@/components/recadrer-fond";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icons } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spacing, Type } from "@/constants/theme";
import { useAppStyle, type FondEcran } from "@/hooks/use-app-style";
import { useDesign } from "@/hooks/use-design";
import {
  garderFondPhoto,
  stockageDisponible,
  supprimerFichier,
} from "@/lib/hors-ligne/stockage";
import { showToast } from "@/lib/toast";

/** Côté le plus long de la photo gardée (px) */
const COTE_MAX = 1600;

const CHOIX: { id: FondEcran; label: string }[] = [
  { id: "soleil", label: "Coucher de soleil" },
  { id: "degrade", label: "Dégradé gris" },
  { id: "uni", label: "Uni" },
  // Rien n'est gardé sur les ordinateurs (partagés) : pas de photo dans le navigateur
  ...(stockageDisponible
    ? [{ id: "photo" as const, label: "Ma photo" }]
    : []),
];

export function FondEcranReglage() {
  const { colors } = useDesign();
  const { fondEcran, flouPhoto, apparence, photo, setPhoto, changer } =
    useAppStyle();
  const [recadre, setRecadre] = useState(false);

  const choisirPhoto = async () => {
    // copies du sélecteur et de la réduction : effacées même si une étape échoue
    const copies: string[] = [];
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
      });
      const a = r.assets?.[0];
      if (r.canceled || !a) return;
      copies.push(a.uri);
      const ctx = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > COTE_MAX)
        ctx.resize(
          a.width > a.height ? { width: COTE_MAX } : { height: COTE_MAX },
        );
      const image = await ctx.renderAsync();
      const jpeg = await image.saveAsync({
        compress: 0.8,
        format: SaveFormat.JPEG,
      });
      copies.push(jpeg.uri);
      const uri = await garderFondPhoto(jpeg.uri);
      if (!uri) return;
      setPhoto(uri);
      changer({ fondEcran: "photo" });
    } catch {
      showToast("La photo n'a pas pu être utilisée.");
    } finally {
      copies.forEach(supprimerFichier);
    }
  };

  const interrupteur = {
    trackColor: {
      true: colors.interrupteur,
      false: colors.backgroundSelected,
    },
    thumbColor: "#FFFFFF",
    // Web : pastille blanche comme sur iPhone (propriétés de react-native-web)
    ...({
      activeThumbColor: "#FFFFFF",
      activeTrackColor: colors.interrupteur,
    } as object),
  };

  return (
    <View style={styles.groupe}>
      <Text style={[styles.label, { color: colors.text }]}>
        Fond d&apos;écran
      </Text>
      <View style={styles.choix} accessibilityRole="radiogroup">
        {CHOIX.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            selected={fondEcran === c.id}
            testID={`fond-${c.id}`}
            onPress={() => {
              if (c.id === "photo" && !photo) void choisirPhoto();
              else changer({ fondEcran: c.id });
            }}
          />
        ))}
      </View>
      {fondEcran === "photo" ? (
        <>
          <Button
            title="Choisir une autre photo"
            icon={Icons.camera}
            variant="secondary"
            onPress={choisirPhoto}
            fullWidth
          />
          <Button
            title="Recadrer ma photo"
            variant="secondary"
            onPress={() => setRecadre(true)}
            fullWidth
            testID="fond-recadrer"
          />
          {photo && recadre ? (
            <RecadrerFond photo={photo} onClose={() => setRecadre(false)} />
          ) : null}
          <View style={styles.ligne}>
            <Text style={[styles.label, styles.texte, { color: colors.text }]}>
              Flouter ma photo
            </Text>
            <Switch
              accessibilityLabel="Flouter ma photo"
              value={flouPhoto}
              onValueChange={(flou) => changer({ flouPhoto: flou })}
              {...interrupteur}
            />
          </View>
        </>
      ) : null}
      {stockageDisponible ? (
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          Votre photo reste sur ce téléphone. Elle n&apos;est pas envoyée et les
          autres ne la voient pas.
        </Text>
      ) : null}
      <Text style={[styles.label, { color: colors.text }]}>Mode sombre</Text>
      <SegmentedControl
        accessibilityLabel="Mode sombre"
        options={[
          { value: "auto", label: "Comme le téléphone" },
          { value: "clair", label: "Clair" },
          { value: "sombre", label: "Sombre" },
        ]}
        value={apparence}
        onChange={(a) => changer({ apparence: a })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: Spacing.two },
  choix: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  texte: { flex: 1 },
  label: { fontSize: Type.body, fontWeight: "600" },
  aide: { fontSize: Type.small, lineHeight: 20 },
});
