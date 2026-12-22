// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Attestation pré-remplie à sa création, pour que l'ouvrier ait le moins possible à écrire :
 *  - retour chez le client (SAV) : le constat reprend « Il reste à faire » de la dernière attestation du bon ;
 *  - devis accepté ou validé sur le même bon : les lignes (codes et quantités) sont reprises.
 */
import type { Report, ReportLine } from "./models";

const plusRecent = (a: Report, b: Report) =>
  b.dateIntervention.localeCompare(a.dateIntervention) ||
  b.updatedAt - a.updatedAt;

/** « Il reste à faire » de la dernière attestation du bon, si elle était à reprendre. */
export function constatPourRetour(
  workOrderId: string,
  documents: readonly Report[],
): string | null {
  const derniere = documents
    .filter((d) => d.type === "attestation" && d.workOrderId === workOrderId)
    .sort(plusRecent)[0];
  if (derniere?.etatIntervention !== "a_reprendre") return null;
  return derniere.resteAFaire?.trim() || null;
}

/** Devis du bon à suivre : l'accepté d'abord, sinon le dernier validé ; jamais un brouillon ni un refusé. */
export function devisDuBon(
  workOrderId: string,
  documents: readonly Report[],
): Report | null {
  const valides = documents
    .filter(
      (d) =>
        d.type === "devis" &&
        d.workOrderId === workOrderId &&
        d.status !== "brouillon" &&
        d.suiteDevis !== "refuse",
    )
    .sort(
      (a, b) =>
        Number(!!b.accepteLe) - Number(!!a.accepteLe) ||
        b.updatedAt - a.updatedAt,
    );
  return valides[0] ?? null;
}

/** Lignes du devis pour l'attestation : mêmes codes et quantités, sans les postes du devis. */
export function lignesDepuisDevis(devis: Pick<Report, "lignes">): ReportLine[] {
  return (devis.lignes ?? [])
    .filter((l) => l.quantite > 0)
    .map(({ poste: _poste, ...l }) => l);
}

/**
 * Lignes (et BPU) d'une nouvelle attestation sur ce bon, reprises du devis ;
 * rien si une attestation du bon a déjà des lignes, pour ne pas les compter deux fois.
 */
export function lignesPourNouvelleAttestation(
  workOrderId: string,
  documents: readonly Report[],
): { lignes: ReportLine[]; bpuId?: string } | null {
  const dejaFaites = documents.some(
    (d) =>
      d.type === "attestation" &&
      d.workOrderId === workOrderId &&
      (d.lignes?.length ?? 0) > 0,
  );
  const devis = dejaFaites ? null : devisDuBon(workOrderId, documents);
  if (!devis) return null;
  const lignes = lignesDepuisDevis(devis);
  if (!lignes.length) return null;
  return devis.bpuId ? { lignes, bpuId: devis.bpuId } : { lignes };
}
