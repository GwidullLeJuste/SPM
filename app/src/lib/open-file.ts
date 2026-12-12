/**
 * Ouvre un fichier stocké (PDF du bon, photo…) : visionneuse intégrée sur le web
 * (les onglets blob:/data: sont bloqués, surtout dans l'aperçu en ligne),
 * visionneuse du téléphone sinon.
 */
import { Linking, Platform } from 'react-native';

import { getDownloadUrl } from '@/services/uploads';

import { fileLabel, showFile } from './file-viewer';

export async function openStoredFile(path: string): Promise<void> {
  const url = await getDownloadUrl(path);
  if (Platform.OS === 'web') {
    showFile({ url, name: fileLabel(path) });
    return;
  }
  await Linking.openURL(url);
}
