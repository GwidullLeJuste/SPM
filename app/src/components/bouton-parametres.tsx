/**
 * Roue dentée « Paramètres » posée dans l'en-tête du premier écran (Ma journée, Suivi) :
 * elle défile avec la page au lieu de flotter par-dessus les cartes. Rien sur ordinateur
 * (Paramètres est en bas de la barre latérale).
 */
import { createContext, use } from "react";

import { Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";

/** Fourni par la barre d'onglets sur téléphone : ouvre la feuille des paramètres */
export const OuvrirParametresContext = createContext<(() => void) | null>(
  null,
);

export function BoutonParametres() {
  const ouvrir = use(OuvrirParametresContext);
  if (!ouvrir) return null;
  return (
    <IconButton
      icon={Icons.reglages}
      accessibilityLabel="Paramètres"
      testID="account-button"
      onPress={ouvrir}
    />
  );
}
