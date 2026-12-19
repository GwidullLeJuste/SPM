/**
 * Colonne à droite d'une ligne de document (attestation, devis) : bouton PDF au-dessus,
 * pastille d'état en dessous, collés au bord pour laisser la place au texte.
 * À utiliser avec LIGNE_DOCUMENT sur la <ListRow> (pas de chevron, sous-titre sur 3 lignes).
 */
import { StyleSheet, View } from "react-native";

import { BoutonPdf } from "@/components/bouton-pdf";
import { StatutIcone } from "@/components/statut-icone";
import { useAuth } from "@/hooks/use-auth";
import { exportAttestation } from "@/lib/export-attestation";
import { canSeePrices } from "@/lib/permissions";
import { statutDocumentDe } from "@/lib/statut-visuel";
import type { Report } from "@/types/models";

/** Réglages de la <ListRow> d'un document : texte plus large, rien n'est coupé trop tôt */
export const LIGNE_DOCUMENT = {
  chevron: false,
  actionsADroite: true,
  subtitleLines: 3,
  style: { gap: 10, paddingRight: 10 },
} as const;

export function ActionsDocument({
  report: r,
  testID,
  avecStatut = true,
}: {
  report: Report;
  testID?: string;
  /** false : l'état est déjà écrit dans la ligne (LigneCarte), PDF seul ici */
  avecStatut?: boolean;
}) {
  const { user, role } = useAuth();
  return (
    <View style={styles.colonne}>
      {/* PDF seulement pour les documents finalisés, jamais les brouillons */}
      {r.status === "brouillon" ? null : (
        <BoutonPdf
          label={`PDF ${r.type === "devis" ? "du devis" : "de l'attestation"}, afficher et partager`}
          size={34}
          onExport={() =>
            exportAttestation(r, {
              etabliPar: user?.displayName,
              sansPrix: !canSeePrices(role),
            })
          }
          testID={`pdf-${r.id}`}
        />
      )}
      {avecStatut ? (
        <StatutIcone statut={statutDocumentDe(r)} etroit testID={testID} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  colonne: { alignItems: "center", gap: 6 },
});
