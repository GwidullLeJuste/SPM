/**
 * Petit bouton PDF à droite d'une ligne (bon, devis, attestation) : affiche le PDF,
 * puis le partage (téléphone : feuille de partage ; web : aperçu « Imprimer / PDF »).
 */
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { useAuth } from "@/hooks/use-auth";
import { canSeePrices } from "@/lib/permissions";
import { useDesign } from "@/hooks/use-design";
import { exportAttestation } from "@/lib/export-attestation";
import { exportBon } from "@/lib/export-bon";
import { showToast } from "@/lib/toast";
import type { Report, WorkOrder } from "@/types/models";

export function BoutonPdf({
  onExport,
  label,
  size = 40,
  testID,
}: {
  onExport: () => Promise<void>;
  label: string;
  /** Diamètre du bouton (40 par défaut) */
  size?: number;
  testID?: string;
}) {
  const { colors } = useDesign();
  const [busy, setBusy] = useState(false);
  if (busy) {
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <IconButton
      icon={Icons.pdf}
      variant="tinted"
      size={size}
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

/** PDF d'une attestation ou d'un devis : rien pour un brouillon (il faut d'abord le valider). */
export function PdfDocument({ report }: { report: Report }) {
  const { user, role } = useAuth();
  if (report.status === "brouillon") return null;
  return (
    <BoutonPdf
      label={`PDF ${report.type === "devis" ? "du devis" : "de l'attestation"}, afficher et partager`}
      onExport={() =>
        exportAttestation(report, {
          etabliPar: user?.displayName,
          sansPrix: !canSeePrices(role),
        })
      }
      testID={`pdf-${report.id}`}
    />
  );
}

/** PDF d'un bon : le fichier d'origine, ou la fiche PDF du bon. */
export function PdfBon({ wo, noms }: { wo: WorkOrder; noms?: string[] }) {
  return (
    <BoutonPdf
      label="PDF du bon, afficher et partager"
      onExport={() => exportBon(wo, { noms })}
      testID={`pdf-bt-${wo.id}`}
    />
  );
}
