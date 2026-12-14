/**
 * Gros bouton d'étape de la fiche d'un bon (Je commence, Faire / Finir l'attestation, Terminé),
 * pour le technicien à qui le bon est attribué. Mêmes étapes que la carte « Ma journée »,
 * sauf « J'y vais » : sur la fiche, la tuile « Y aller » est juste au-dessus.
 */
import { prochaineEtape, type EtapeSuivante } from "@/lib/statut-intervention";
import type { Report, WorkOrder } from "@/types/models";

/** Statuts où le technicien peut encore agir (les mêmes que la montre) */
const AGISSABLES: WorkOrder["status"][] = [
  "a_planifier",
  "planifie",
  "en_cours",
];

/** L'étape à proposer sur la fiche, ou `null` (pas mon bon, déjà fait, devis, annulé…) */
export function etapeFicheBon(
  wo: WorkOrder,
  reports: readonly Report[],
  uid: string | null | undefined,
): EtapeSuivante | null {
  if (!uid || !wo.assignedTo.includes(uid)) return null;
  if (!AGISSABLES.includes(wo.status)) return null;
  // « Parti » : l'heure ne compte plus (elle ne sert qu'à choisir entre J'y vais et Je commence)
  const e = prochaineEtape(wo, reports, { now: 0, parti: true });
  return e.etape === "fait" || e.etape === "y_aller" ? null : e;
}
