/**
 * Petit bouton PDF à droite d'une ligne (bon, devis, attestation) : affiche le PDF,
 * puis le partage (téléphone : feuille de partage ; web : aperçu « Imprimer / PDF »).
 */
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { Icons } from '@/components/ui/icon';
import { useDesign } from '@/hooks/use-design';
import { showToast } from '@/lib/toast';

export function BoutonPdf({ onExport, label, testID }: { onExport: () => Promise<void>; label: string; testID?: string }) {
  const { colors } = useDesign();
  const [busy, setBusy] = useState(false);
  if (busy) {
    return (
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <IconButton
      icon={Icons.pdf}
      variant="tinted"
      size={40}
      accessibilityLabel={label}
      testID={testID}
      onPress={async () => {
        setBusy(true);
        try {
          await onExport();
        } catch {
          showToast("Le PDF n'a pas pu être créé.");
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
