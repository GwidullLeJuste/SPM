/**
 * Photos d'une attestation, par catégorie (défauts constatés, avant, après) :
 * appareil photo du téléphone ou galerie, miniatures, agrandir, retirer.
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

import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { openStoredFile } from "@/lib/open-file";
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
  useEffect(() => {
    let alive = true;
    getDownloadUrl(photo.path).then(
      (u) => alive && setUrl(u),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [photo.path]);
  return (
    <View style={styles.thumbWrap}>
      <Pressable
        onPress={() => openStoredFile(photo.path).catch(() => undefined)}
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
  const [busy, setBusy] = useState(false);
  const mine = photos.filter((p) => p.kind === kind);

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
    const r =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.[0]) return;
    setBusy(true);
    try {
      await onAdd({
        uri: r.assets[0].uri,
        mimeType: r.assets[0].mimeType ?? "image/jpeg",
      });
    } finally {
      setBusy(false);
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
          {busy ? (
            <View
              style={[
                styles.thumb,
                { backgroundColor: colors.backgroundSelected },
              ]}
            >
              <ActivityIndicator />
            </View>
          ) : null}
        </View>
      ) : busy ? (
        <ActivityIndicator style={styles.busy} />
      ) : null}
      {readOnly ? null : (
        <View style={styles.actions}>
          <Button
            title="Photographier"
            icon={Icons.camera}
            size="medium"
            variant="secondary"
            onPress={() => add("camera")}
            style={styles.flex}
            testID={`photo-${kind}`}
          />
          <Button
            title="Galerie"
            icon={Icons.image}
            size="medium"
            variant="secondary"
            onPress={() => add("library")}
            style={styles.flex}
          />
        </View>
      )}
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
