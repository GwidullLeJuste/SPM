/**
 * Photo (ou 3 lettres) de la personne connectée, en haut du premier écran (Ma journée, Suivi) :
 * un appui ouvre les Paramètres (choix de Ludwig 24/12 : pas de roue dentée à côté du profil).
 * Sur ordinateur, Paramètres est en bas de la barre latérale : la photo reste, sans action
 * (`seulementSiAction` la cache).
 */
import { createContext, use, useMemo } from "react";

import { AvatarTech } from "@/components/avatar-tech";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useAuth } from "@/hooks/use-auth";

/** Fourni par la barre d'onglets sur téléphone : ouvre la feuille des paramètres */
export const OuvrirParametresContext = createContext<(() => void) | null>(
  null,
);

export function BoutonParametres({
  seulementSiAction = false,
}: {
  /** Ne rien montrer quand il n'y a pas de paramètres à ouvrir (ordinateur) */
  seulementSiAction?: boolean;
}) {
  const ouvrir = use(OuvrirParametresContext);
  const { user } = useAuth();
  const moi = useMemo(
    () => (user ? new Map([[user.uid, user]]) : null),
    [user],
  );
  if (!user || !moi || (!ouvrir && seulementSiAction)) return null;
  const photo = (
    <AvatarTech
      assignedTo={[user.uid]}
      users={moi}
      prefixe="Connecté :"
      size={44}
    />
  );
  if (!ouvrir) return photo;
  return (
    <PressableScale
      onPress={ouvrir}
      accessibilityRole="button"
      accessibilityLabel="Mon profil et paramètres"
      accessibilityHint="Ouvre les paramètres"
      testID="account-button"
      hitSlop={4}
    >
      {photo}
    </PressableScale>
  );
}
