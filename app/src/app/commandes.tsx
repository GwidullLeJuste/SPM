/**
 * Écran Commandes de matériel (ouvert depuis l'Accueil, une notification ou un lien).
 * La même liste est dans l'onglet Commandes de Docs.
 */
import { useLocalSearchParams } from "expo-router";

import { CommandesContenu } from "@/components/commandes-liste";
import { Screen } from "@/components/ui/screen";
import type { FiltreCommande } from "@/lib/commandes";

export default function CommandesScreen() {
  const { id, etape } = useLocalSearchParams<{
    id?: string;
    etape?: FiltreCommande;
  }>();
  return (
    <Screen testID="ecran-commandes">
      <CommandesContenu idParam={id} etape={etape} />
    </Screen>
  );
}

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
