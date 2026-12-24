/**
 * Photos d'une attestation, par catégorie (défauts constatés, avant, après) :
 * appareil photo du téléphone ou galerie, miniatures, agrandir, retirer.
 * Galerie : plusieurs photos d'un coup. Appareil photo : après chaque photo,
 * « Autre photo » relance l'appareil sans repasser par les boutons.
 * GoPro : troisième bouton, sur l'iPhone de Ludwig seulement (lib/gopro).
 */
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { GoproSheet } from "@/components/gopro-sheet";
import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { gopro } from "@/gopro";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { goproPermise } from "@/lib/gopro";
import { supprimerFichier } from "@/lib/hors-ligne/stockage";
import { openStoredFile } from "@/lib/open-file";
import { reduirePhoto } from "@/lib/reduire-photo";
import { showToast } from "@/lib/toast";
import { useEnAttente } from "@/services/file-envoi";
import { getDownloadUrl } from "@/services/uploads";
import type { PhotoKind, ReportPhoto } from "@/types/models";

export type NewPhoto = { uri: string; mimeType: string };

function Thumb({
  photo,
  onRemove,
}: {
  photo: ReportPhoto;
  onRemove?: () => void;
}) {
  const { colors } = useDesign();
  const [url, setUrl] = useState<string | null>(null);
  // Prise depuis la montre et pas encore copiée : relue quand la file d'envoi change
  const [absente, setAbsente] = useState(false);
  const enAttente = useEnAttente();
  const relire = photo.gopro ? enAttente : 0;
  useEffect(() => {
    let alive = true;
    getDownloadUrl(photo.path).then(
      (u) => alive && setUrl(u),
      () => alive && setAbsente(!!photo.gopro),
    );
    return () => {
      alive = false;
    };
  }, [photo.path, photo.gopro, relire]);
  return (
    <View style={styles.thumbWrap}>
      <Pressable
        onPress={() =>
          !url && absente
            ? showToast("Photo encore sur la GoPro.")
            : openStoredFile(photo.path).catch(() =>
                showToast(
                  "La photo n'a pas pu être ouverte : vérifiez la connexion.",
                ),
              )
        }
        accessibilityRole="imagebutton"
        accessibilityLabel="Agrandir la photo"
        style={[styles.thumb, { backgroundColor: colors.backgroundSelected }]}
      >
        {url ? (
          <Image
            source={{ uri: url }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        ) : absente ? (
          <Icon name={Icons.gopro} size={28} color={colors.textSecondary} />
        ) : (
          <ActivityIndicator />
        )}
      </Pressable>
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel="Retirer la photo"
          hitSlop={8}
          style={[styles.remove, { backgroundColor: colors.danger }]}
        >
          <Icon name={Icons.close} size={14} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}

export function PhotoSection({
  kind,
  title,
  hint,
  photos,
  onAdd,
  onRemove,
  readOnly,
}: {
  kind: PhotoKind;
  title: string;
  hint?: string;
  photos: ReportPhoto[];
  onAdd: (p: NewPhoto) => Promise<void>;
  onRemove: (p: ReportPhoto) => void;
  readOnly?: boolean;
}) {
  const { colors } = useDesign();
  // Photos en cours d'envoi (miniatures d'attente)
  const [enCours, setEnCours] = useState(0);
  const { user } = useAuth();
  const avecGopro = goproPermise(user) && gopro.disponible();
  const [goproOuverte, setGoproOuverte] = useState(false);
  const mine = photos.filter((p) => p.kind === kind);

  /** Envoie les photos une par une (chacune garde sa file d'envoi hors ligne). */
  async function envoyer(
    assets: { uri: string; mimeType?: string; width: number; height: number }[],
  ) {
    setEnCours(assets.length);
    try {
      for (const [i, a] of assets.entries()) {
        await onAdd(
          await reduirePhoto({
            uri: a.uri,
            mimeType: a.mimeType ?? "image/jpeg",
            width: a.width,
            height: a.height,
          }),
        );
        setEnCours(assets.length - i - 1);
      }
    } finally {
      setEnCours(0);
    }
  }

  /** Après une photo : en prendre une autre tout de suite, ou s'arrêter. */
  const encoreUne = () =>
    new Promise<boolean>((resolve) => {
      if (Platform.OS === "web") return resolve(false);
      Alert.alert(
        "Photo ajoutée",
        "Prendre une autre photo ?",
        [
          { text: "Terminé", style: "cancel", onPress: () => resolve(false) },
          { text: "Autre photo", onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

  async function add(source: "camera" | "library") {
    if (source === "camera" && Platform.OS !== "web") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Appareil photo",
          "Autorisez l'appareil photo dans les réglages du téléphone.",
        );
        return;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.6,
    };
    if (source === "library") {
      const r = await ImagePicker.launchImageLibraryAsync({
        ...opts,
        allowsMultipleSelection: true,
        orderedSelection: true,
      });
      if (r.canceled || !r.assets?.length) return;
      await envoyer(r.assets);
      return;
    }
    for (;;) {
      const r = await ImagePicker.launchCameraAsync(opts);
      if (r.canceled || !r.assets?.[0]) return;
      await envoyer([r.assets[0]]);
      if (!(await encoreUne())) return;
    }
  }

  function remove(p: ReportPhoto) {
    const go = () => onRemove(p);
    if (Platform.OS === "web") {
      if (window.confirm("Retirer cette photo ?")) go();
    } else
      Alert.alert("Retirer cette photo ?", undefined, [
        { text: "Annuler", style: "cancel" },
        { text: "Retirer", style: "destructive", onPress: go },
      ]);
  }

  return (
    <View style={styles.wrap} testID={`photos-${kind}`}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {hint ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {hint}
        </Text>
      ) : null}
      {mine.length ? (
        <View style={styles.grid}>
          {mine.map((p) => (
            <Thumb
              key={p.path}
              photo={p}
              onRemove={readOnly ? undefined : () => remove(p)}
            />
          ))}
          {Array.from({ length: enCours }, (_, i) => (
            <View
              key={`envoi-${i}`}
              style={[
                styles.thumb,
                { backgroundColor: colors.backgroundSelected },
              ]}
            >
              <ActivityIndicator />
            </View>
          ))}
        </View>
      ) : enCours ? (
        <ActivityIndicator style={styles.busy} />
      ) : null}
      {readOnly ? null : (
        <View style={styles.actions}>
          <Button
            title="Photographier"
            icon={Icons.camera}
            size="medium"
            variant="secondary"
            disabled={enCours > 0}
            onPress={() => add("camera")}
            style={styles.flex}
            testID={`photo-${kind}`}
          />
          <Button
            title="Galerie"
            accessibilityHint="Choisir une ou plusieurs photos"
            icon={Icons.image}
            size="medium"
            variant="secondary"
            disabled={enCours > 0}
            onPress={() => add("library")}
            style={styles.flex}
          />
        </View>
      )}
      {avecGopro && !readOnly ? (
        <Button
          title="GoPro"
          accessibilityHint="Choisir des photos prises avec la GoPro"
          icon={Icons.gopro}
          size="medium"
          variant="secondary"
          disabled={enCours > 0}
          onPress={() => setGoproOuverte(true)}
          fullWidth
          testID={`gopro-${kind}`}
        />
      ) : null}
      {goproOuverte ? (
        <GoproSheet
          onClose={() => setGoproOuverte(false)}
          onPhotos={(copiees) =>
            void envoyer(copiees)
              .catch(() => showToast("Une photo n'a pas pu être ajoutée."))
              .finally(() => copiees.forEach((p) => supprimerFichier(p.uri)))
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  title: { fontSize: Type.body, fontWeight: "700" },
  hint: { fontSize: Type.small },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  thumbWrap: { width: 96, height: 96 },
  thumb: {
    width: 96,
    height: 96,
    borderRadius: Radius.medium,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", gap: Spacing.two },
  flex: { flex: 1 },
  busy: { alignSelf: "flex-start" },
});
