/**
 * Voiture (module natif SpmVoiture, modules/spm-voiture) : range sur le téléphone les numéros
 * du bouton « Appeler » de CarPlay et d'Android Auto. Sans effet sur le web.
 */
import { requireOptionalNativeModule } from "expo-modules-core";

const natif = requireOptionalNativeModule<{
  telephones(json: string): void;
}>("SpmVoiture");

export function envoyerTelephonesVoiture(t: Record<string, string>): void {
  try {
    natif?.telephones(JSON.stringify(t));
  } catch {
    // La voiture ne doit jamais gêner l'appli
  }
}
