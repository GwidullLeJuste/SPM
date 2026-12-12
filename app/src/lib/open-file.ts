/**
 * Ouvre un fichier stocké (PDF du bon, photo…) : nouvel onglet sur ordinateur,
 * visionneuse du téléphone sinon.
 */
import { Linking, Platform } from 'react-native';

import { getDownloadUrl } from '@/services/uploads';

export async function openStoredFile(path: string): Promise<void> {
  let url = await getDownloadUrl(path);
  if (Platform.OS === 'web') {
    // Les navigateurs refusent d'ouvrir une adresse data: dans un onglet : on passe par un blob.
    if (url.startsWith('data:')) url = URL.createObjectURL(await (await fetch(url)).blob());
    window.open(url, '_blank', 'noopener');
    return;
  }
  await Linking.openURL(url);
}
