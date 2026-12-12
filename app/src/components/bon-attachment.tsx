/**
 * « Joindre le bon » : choisir le PDF reçu par mail (ou photographier le bon),
 * le lire sur l'appareil et pré-remplir le formulaire.
 */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, Icons } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Spacing, Type } from '@/constants/theme';
import { useDesign } from '@/hooks/use-design';
import { extractFromFile } from '@/services/extraction';
import type { ExtractedFields } from '@/types/models';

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
}: {
  file: AttachedFile | null;
  onRead: (fields: ExtractedFields, file: AttachedFile) => void;
  onRemove: () => void;
  /** Résumé après lecture (« 8 champs remplis… ») */
  summary?: { filled: number; warnings: string[] } | null;
}) {
  const { colors } = useDesign();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handle(uri: string, name: string, mimeType: string) {
    setError(null);
    setBusy('Lecture du bon…');
    try {
      const res = await extractFromFile({ localUri: uri, fileName: name, mimeType, kind: 'bon', onProgress: setBusy });
      onRead(res.fields, { uri, name, mimeType, uploadPath: res.uploadPath });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le fichier n'a pas pu être joint.");
    } finally {
      setBusy(null);
    }
  }

  async function pickFile() {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    await handle(a.uri, a.name, a.mimeType ?? (a.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'));
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Autorisez l'appareil photo dans les réglages du téléphone.");
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ quality: 0.9 });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    await handle(a.uri, a.fileName ?? `photo-bon-${Date.now()}.jpg`, a.mimeType ?? 'image/jpeg');
  }

  if (busy) {
    return (
      <Card>
        <View style={styles.row}>
          <ActivityIndicator color={colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]}>{busy}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              Lecture sur l&apos;appareil, rien n&apos;est envoyé à un service extérieur.
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  if (file) {
    return (
      <Card accent={summary && summary.filled > 0 ? 'success' : 'warning'}>
        <View style={styles.row}>
          <Icon name={file.mimeType.includes('pdf') ? Icons.pdf : Icons.camera} size={26} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {file.name}
            </Text>
            {summary ? (
              <Text style={[styles.sub, { color: summary.filled > 0 ? colors.success : colors.warning }]}>
                {summary.filled > 0
                  ? `${summary.filled} champ${summary.filled > 1 ? 's' : ''} rempli${summary.filled > 1 ? 's' : ''} automatiquement : vérifiez avant d'enregistrer.`
                  : 'Rien de lisible : complétez à la main.'}
              </Text>
            ) : null}
            {summary?.warnings.map((w) => (
              <Text key={w} style={[styles.sub, { color: colors.textSecondary }]}>
                {w}
              </Text>
            ))}
          </View>
          <IconButton icon={Icons.close} accessibilityLabel="Retirer le fichier" onPress={onRemove} variant="plain" />
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <View style={styles.inner}>
        <View style={styles.row}>
          <Icon name={Icons.magic} size={26} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: colors.text }]}>Joindre le bon</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              Le PDF reçu par mail ou une photo : l&apos;application lit le bon et remplit le formulaire.
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button title="Choisir le PDF" icon={Icons.attach} onPress={pickFile} size="medium" style={styles.flex} testID="joindre-pdf" />
          {Platform.OS !== 'web' ? (
            <Button title="Photographier" icon={Icons.camera} variant="secondary" onPress={takePhoto} size="medium" style={styles.flex} />
          ) : null}
        </View>
        {error ? <Text style={[styles.sub, { color: colors.danger }]}>{error}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.one },
  buttons: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  title: { fontSize: Type.body, fontWeight: '700' },
  sub: { fontSize: Type.small, marginTop: 2 },
});
