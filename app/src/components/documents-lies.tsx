/** Liste des attestations / devis liés à un bon, avec accès direct. */
import { router } from "expo-router";
import { Text } from "react-native";

import { ActionsDocument, LIGNE_DOCUMENT } from "@/components/actions-document";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { canSeePrices } from "@/lib/permissions";
import { formatDateShortFr, formatEuro } from "@/lib/format";
import type { Report } from "@/types/models";

export function DocumentsLies({
  reports,
  vide,
  onOpen,
}: {
  reports: Report[];
  vide?: string;
  onOpen?: () => void;
}) {
  const { colors } = useDesign();
  const { role } = useAuth();
  const voitPrix = canSeePrices(role);
  if (!reports.length)
    return vide ? (
      <Text style={{ color: colors.textSecondary }}>{vide}</Text>
    ) : null;
  return (
    <ListGroup>
      {reports.map((r, i) => (
        <ListRow
          key={r.id}
          icon={r.type === "devis" ? Icons.pdf : Icons.documents}
          iconTone={r.status === "brouillon" ? "warning" : "success"}
          title={`${r.type === "devis" ? "Devis" : "Attestation"}${r.type === "devis" && r.numeroDevis ? ` ${r.numeroDevis}` : ""}`}
          subtitle={[
            formatDateShortFr(r.dateIntervention),
            r.type === "devis" && r.totalHT && voitPrix
              ? `${formatEuro(r.totalHT)} HT`
              : (r.intervenant?.nom ?? ""),
            r.locataire?.nom ?? "",
          ]
            .filter(Boolean)
            .join(" · ")}
          {...LIGNE_DOCUMENT}
          right={<ActionsDocument report={r} testID={`statut-lie-${r.id}`} />}
          separator={i < reports.length - 1}
          onPress={() => {
            onOpen?.();
            router.push(`/document/${r.id}`);
          }}
          testID={`lie-${r.id}`}
        />
      ))}
    </ListGroup>
  );
}
