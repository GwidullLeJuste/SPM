/**
 * Photos plus légères avant l'envoi (iPhone, Android) : le plus grand côté passe à
 * 1600 px au plus, en JPEG. Une photo de 12 Mpx (3 à 4 Mo) tombe à 300-500 ko : l'envoi
 * en 4G est bien plus rapide et le stockage grossit moins vite. En cas d'échec, la photo
 * d'origine est gardée (on ne perd jamais une photo).
 */
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { tailleReduite } from "./taille-photo";

export async function reduirePhoto(p: {
  uri: string;
  mimeType: string;
  width?: number;
  height?: number;
}): Promise<{ uri: string; mimeType: string }> {
  const cible = tailleReduite(p.width, p.height);
  if (!cible) return { uri: p.uri, mimeType: p.mimeType };
  try {
    const image = await ImageManipulator.manipulate(p.uri)
      .resize(cible)
      .renderAsync();
    const r = await image.saveAsync({
      compress: 0.7,
      format: SaveFormat.JPEG,
    });
    return { uri: r.uri, mimeType: "image/jpeg" };
  } catch {
    return { uri: p.uri, mimeType: p.mimeType };
  }
}
