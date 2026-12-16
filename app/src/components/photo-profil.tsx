/**
 * Photo de profil de la personne connectée (ou ses 3 lettres) en grand, avec « Changer la photo » :
 * prise avec l'appareil ou choisie dans la galerie, recadrée en carré puis réduite à 256 px (JPEG).
 */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { PhotoRonde } from "@/components/avatar-tech";
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Pastille } from "@/components/ui/pastille";
import { Spacing } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { askChoice } from "@/lib/choices";
import { troisLettres } from "@/lib/technicien";
import { showToast } from "@/lib/toast";
import { changerPhoto, retirerPhoto } from "@/services/compte";
import type { AppUser } from "@/types/models";

const COTE = 256;

/** Carré centré, réduit à 256 px, en JPEG. */
async function preparer(a: ImagePicker.ImagePickerAsset): Promise<string> {
  const c = Math.min(a.width || COTE, a.height || COTE);
  const ctx = ImageManipulator.manipulate(a.uri);
  if (a.width && a.height && a.width !== a.height)
    ctx.crop({
      originX: Math.round((a.width - c) / 2),
      originY: Math.round((a.height - c) / 2),
      width: c,
      height: c,
    });
  const img = await ctx.resize({ width: COTE, height: COTE }).renderAsync();
  const r = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return r.uri;
}

export function PhotoProfil({ user }: { user: AppUser }) {
  const { colors } = useDesign();
  const [busy, setBusy] = useState(false);
  const couleur = user.color ?? colors.primary;

  const envoyer = async (camera: boolean) => {
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    };
    if (camera) {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted)
        return showToast("Autorisez l'appareil photo dans les réglages du téléphone.");
    }
    const r = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return;
    setBusy(true);
    try {
      await changerPhoto(user.uid, await preparer(a));
      showToast("Photo enregistrée");
    } catch {
      showToast("La photo n'a pas pu être enregistrée. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const retirer = async () => {
    setBusy(true);
    try {
      await retirerPhoto(user.uid);
      showToast("Photo retirée");
    } catch {
      showToast("La photo n'a pas pu être retirée. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const choisir = () =>
    askChoice({
      title: "Photo de profil",
      choices: [
        ...(Platform.OS === "web"
          ? []
          : [
              {
                label: "Prendre une photo",
                icon: Icons.camera,
                run: () => void envoyer(true),
              },
            ]),
        {
          label: "Choisir dans la galerie",
          icon: Icons.image,
          run: () => void envoyer(false),
          testID: "photo-galerie",
        },
        ...(user.photo
          ? [
              {
                label: "Retirer la photo",
                icon: Icons.delete,
                run: () => void retirer(),
                testID: "photo-retirer",
              },
            ]
          : []),
      ],
    });

  return (
    <View style={styles.bloc}>
      {user.photo ? (
        <PhotoRonde
          uri={user.photo}
          contour={couleur}
          epais={3}
          size={96}
          accessibilityLabel="Votre photo de profil"
          testID="photo-profil"
        />
      ) : (
        <Pastille couleur={couleur} size={96} accessibilityLabel="Pas de photo">
          {(fg) => (
            <Text style={[styles.lettres, { color: fg }]}>
              {troisLettres(user.displayName)}
            </Text>
          )}
        </Pastille>
      )}
      <Button
        title={user.photo ? "Changer la photo" : "Ajouter une photo"}
        icon={Icons.camera}
        variant="secondary"
        loading={busy}
        onPress={choisir}
        testID="changer-photo"
      />
      <Text style={[styles.aide, { color: colors.textSecondary }]}>
        Elle remplace vos 3 lettres dans les pastilles des bons, documents et
        de l&apos;agenda.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { alignItems: "center", gap: Spacing.two },
  lettres: { fontSize: 28, fontWeight: "800" },
  aide: { fontSize: 13, textAlign: "center" },
});
