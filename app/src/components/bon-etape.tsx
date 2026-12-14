/**
 * Fiche d'un bon : LE gros bouton de l'étape suivante pour le technicien du bon
 * (Je commence, Faire / Finir l'attestation, Terminé). Mêmes règles que « Ma journée ».
 */
import { router } from "expo-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Icons, type IconName } from "@/components/ui/icon";
import { useDebutsIntervention } from "@/hooks/use-debuts-intervention";
import { etapeFicheBon } from "@/lib/etape-fiche-bon";
import {
  changerStatutIntervention,
  type Etape,
} from "@/lib/statut-intervention";
import { showToast } from "@/lib/toast";
import type { Report, WorkOrder } from "@/types/models";

type Props = {
  wo: WorkOrder;
  reports: readonly Report[];
  uid: string | null | undefined;
};

const BOUTON: Partial<Record<Etape, { titre: string; icon: IconName }>> = {
  commencer: { titre: "Je commence", icon: Icons.enCours },
  attestation: { titre: "Faire l'attestation", icon: Icons.rediger },
  finir_attestation: { titre: "Finir l'attestation", icon: Icons.rediger },
  terminer: { titre: "Terminé", icon: Icons.check },
};

export function BonEtape({ wo, reports, uid }: Props) {
  const [occupe, setOccupe] = useState(false);
  const { noter } = useDebutsIntervention();
  const suite = etapeFicheBon(wo, reports, uid);
  const bouton = suite ? BOUTON[suite.etape] : undefined;
  if (!suite || !bouton || !uid) return null;

  const changer = async (action: "commencer" | "terminer") => {
    setOccupe(true);
    try {
      await changerStatutIntervention(wo, action, uid);
      // Même heure de début que sur l'accueil (« En cours depuis … »)
      if (action === "commencer") noter(wo.id, Date.now());
      showToast(
        action === "commencer"
          ? "C'est parti, intervention en cours"
          : "Intervention terminée",
      );
    } catch (e) {
      showToast(
        e instanceof Error && e.message
          ? e.message
          : "Impossible d'enregistrer.",
      );
    } finally {
      setOccupe(false);
    }
  };

  const agir = () => {
    switch (suite.etape) {
      case "commencer":
        return void changer("commencer");
      case "terminer":
        return void changer("terminer");
      case "finir_attestation":
        return router.push(`/document/${suite.attestationId}`);
      case "attestation":
        return router.push({
          pathname: "/document/nouveau",
          params: { wo: wo.id, type: "attestation" },
        });
    }
  };

  return (
    <Button
      title={bouton.titre}
      icon={bouton.icon}
      onPress={agir}
      loading={occupe}
      size="xl"
      fullWidth
      testID={`etape-${suite.etape}`}
    />
  );
}
