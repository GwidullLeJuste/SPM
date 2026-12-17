/**
 * « Joindre le bon » : scanner le bon en PDF ou choisir le PDF reçu par mail,
 * le lire sur l'appareil et pré-remplir le formulaire.
 */
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { scanFacture } from "@/lib/scan-facture";
import {
  attachAndRead,
  attachFile,
  extractFromFile,
} from "@/services/extraction";
import type { ExtractedFields } from "@/types/models";

export interface AttachedFile {
  uri: string;
  name: string;
  mimeType: string;
  uploadPath: string;
}

export function BonAttachment({
  file,
  onRead,
  onRemove,
  summary,
  mode = "bon",
  onTexte,
  boutonsSeuls = false,
}: {
  file: AttachedFile | null;
  onRead: (fields: ExtractedFields, file: AttachedFile) => void;
  onRemove: () => void;
  /** Résumé après lecture (« 8 champs remplis… ») */
  summary?: { filled: number; warnings: string[] } | null;
  /** « piece » : urgence, le fichier (photo, capture, mail) est joint sans être lu */
  mode?: "bon" | "piece";
  /** « piece » : la capture est aussi lue ; texte reconnu (vide si rien n'a pu être lu) */
  onTexte?: (texte: string) => void;
  /** Dans l'encart de l'urgence : seulement les boutons « Photos » et « Fichiers », sans cadre */
  boutonsSeuls?: boolean;
}) {
  const piece = mode === "piece";
  const { colors } = useDesign();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handle(
    uri: string,
    name: string,
    mimeType: string,
    pageImages?: string[],
  ) {
    setError(null);
    setBusy(
      piece
        ? onTexte
          ? "Lecture du message…"
          : "Envoi de la pièce jointe…"
        : "Lecture du bon…",
    );
    try {
      if (piece && onTexte) {
        const res = await attachAndRead({
          localUri: uri,
          fileName: name,
          mimeType,
          pageImages,
          onProgress: setBusy,
        });
        onRead({}, { uri, name, mimeType, uploadPath: res.uploadPath });
        onTexte(res.texte);
        return;
      }
      if (piece) {
        const uploadPath = await attachFile({
          localUri: uri,
          fileName: name,
          mimeType,
        });
        onRead({}, { uri, name, mimeType, uploadPath });
        return;
      }
      const res = await extractFromFile({
        localUri: uri,
        fileName: name,
        mimeType,
        kind: "bon",
        pageImages,
        onProgress: setBusy,
      });
      onRead(res.fields, { uri, name, mimeType, uploadPath: res.uploadPath });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Le fichier n'a pas pu être joint.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function pickFile() {
    const r = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    await handle(
      a.uri,
      a.name,
      a.mimeType ??
        (a.name.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "image/jpeg"),
    );
  }

  async function scanner() {
    try {
      const s = await scanFacture(null, piece ? "urgence" : "bon");
      if (s) await handle(s.uri, s.name, s.mimeType, s.pageImages);
    } catch {
      setError("Le scanner n'a pas pu s'ouvrir.");
    }
  }

  async function pickImage() {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    await handle(
      a.uri,
      a.fileName ?? `capture-urgence-${Date.now()}.jpg`,
      a.mimeType ?? "image/jpeg",
    );
  }

  /** Cadre : une carte, ou rien dans l'encart de l'urgence (déjà une carte) */
  const cadre = (enfants: ReactNode, accent?: "success" | "warning") =>
    boutonsSeuls ? (
      <View>{enfants}</View>
    ) : (
      <Card accent={accent}>{enfants}</Card>
    );

  if (busy) {
    return cadre(
      <View style={styles.row}>
        <ActivityIndicator color={colors.primary} />
        <View style={styles.flex}>
          <Text style={[styles.title, { color: colors.text }]}>{busy}</Text>
          {piece ? null : (
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              Lecture sur l&apos;appareil, rien n&apos;est envoyé à un service
              extérieur.
            </Text>
          )}
        </View>
      </View>,
    );
  }

  if (file) {
    return cadre(
      <View style={styles.row}>
        <Icon
          name={file.mimeType.includes("pdf") ? Icons.pdf : Icons.camera}
          size={26}
          color={colors.primary}
        />
        <View style={styles.flex}>
          <Text
            style={[styles.title, { color: colors.text }]}
            numberOfLines={1}
          >
            {file.name}
          </Text>
          {piece ? (
            <Text style={[styles.sub, { color: colors.success }]}>
              Pièce jointe à l&apos;urgence.
            </Text>
          ) : null}
          {!piece && summary ? (
            <Text
              style={[
                styles.sub,
                {
                  color: summary.filled > 0 ? colors.success : colors.warning,
                },
              ]}
            >
              {summary.filled > 0
                ? `${summary.filled} champ${summary.filled > 1 ? "s" : ""} rempli${summary.filled > 1 ? "s" : ""} automatiquement : vérifiez avant d'enregistrer.`
                : "Rien de lisible : complétez à la main."}
            </Text>
          ) : null}
          {summary?.warnings.map((w) => (
            <Text key={w} style={[styles.sub, { color: colors.textSecondary }]}>
              {w}
            </Text>
          ))}
        </View>
        <IconButton
          icon={Icons.close}
          accessibilityLabel="Retirer le fichier"
          onPress={onRemove}
          variant="plain"
        />
      </View>,
      piece || (summary && summary.filled > 0) ? "success" : "warning",
    );
  }

  if (boutonsSeuls) {
    return (
      <View style={styles.inner}>
        <View style={styles.buttons}>
          <Button
            title="Photos"
            icon={Icons.image}
            variant="secondary"
            onPress={pickImage}
            size="medium"
            style={styles.flex}
            testID="joindre-galerie"
          />
          <Button
            title="Fichiers"
            icon={Icons.attach}
            variant="secondary"
            onPress={pickFile}
            size="medium"
            style={styles.flex}
            testID="joindre-piece"
          />
        </View>
        {error ? (
          <Text style={[styles.sub, { color: colors.danger }]}>{error}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <Card>
      <View style={styles.inner}>
        <View style={styles.row}>
          <Icon
            name={piece ? Icons.attach : Icons.magic}
            size={26}
            color={colors.primary}
          />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]}>
              {piece ? "Joindre le message (facultatif)" : "Joindre le bon"}
            </Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {piece
                ? onTexte
                  ? "Capture d’écran du mail ou du SMS, ou une photo : l’application la lit et remplit ce qu’elle reconnaît. Elle est gardée avec l’urgence."
                  : "Capture du SMS ou du mail du gestionnaire, ou une photo. Elle est gardée avec l’urgence."
                : "Le PDF reçu par mail ou une photo : l’application lit le bon et remplit le formulaire."}
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button
            title="Scanner"
            icon={Icons.camera}
            onPress={scanner}
            size="medium"
            style={styles.flex}
            testID="scanner-bon"
          />
          {piece && Platform.OS !== "web" ? (
            <Button
              title="Galerie"
              icon={Icons.image}
              variant="secondary"
              onPress={pickImage}
              size="medium"
              style={styles.flex}
              testID="joindre-galerie"
            />
          ) : null}
          <Button
            title={piece ? "Fichier" : "Choisir le PDF"}
            icon={Icons.attach}
            variant="secondary"
            onPress={pickFile}
            size="medium"
            style={styles.flex}
            testID={piece ? "joindre-piece" : "joindre-pdf"}
          />
        </View>
        {error ? (
          <Text style={[styles.sub, { color: colors.danger }]}>{error}</Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { gap: Spacing.three },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    padding: Spacing.one,
  },
  buttons: { flexDirection: "row", gap: Spacing.two, flexWrap: "wrap" },
  title: { fontSize: Type.body, fontWeight: "700" },
  sub: { fontSize: Type.small, marginTop: 2 },
});
