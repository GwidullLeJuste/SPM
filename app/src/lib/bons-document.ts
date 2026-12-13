/**
 * Bon de travaux à associer à une attestation ou un devis : les bons du même locataire d'abord,
 * puis ceux de la même résidence, puis les autres ; les plus récents en premier dans chaque groupe.
 * (On revient souvent chez les mêmes personnes pour une autre raison, donc un autre bon.)
 */
import { normalizeSearch } from "@/lib/annuaire";
import { filtrerBons } from "@/lib/bons-recherche";
import type { Report, WorkOrder } from "@/types/models";

export type ProximiteBon = "locataire" | "residence" | "autre";

const cle = (s?: string | null) => normalizeSearch(s ?? "").trim();

export function proximite(
  doc: Pick<Report, "locataire" | "residence">,
  w: Pick<WorkOrder, "locataire" | "residence">,
): ProximiteBon {
  const memeResidence =
    !!cle(doc.residence) && cle(doc.residence) === cle(w.residence);
  const nom = cle(doc.locataire?.nom);
  if (
    nom &&
    nom === cle(w.locataire?.nom) &&
    (memeResidence || !cle(doc.residence))
  )
    return "locataire";
  return memeResidence ? "residence" : "autre";
}

const RANG: Record<ProximiteBon, number> = {
  locataire: 0,
  residence: 1,
  autre: 2,
};

export function bonsPourDocument(
  doc: Pick<Report, "locataire" | "residence">,
  bons: WorkOrder[],
  q: string,
): { w: WorkOrder; proche: ProximiteBon }[] {
  const recherche = q.trim();
  return (
    filtrerBons(bons, recherche)
      .map((w) => ({ w, proche: proximite(doc, w) }))
      // Sans recherche : seulement les bons du locataire et de la résidence
      .filter(({ proche }) => recherche || proche !== "autre")
      .sort(
        (a, b) =>
          RANG[a.proche] - RANG[b.proche] || b.w.createdAt - a.w.createdAt,
      )
  );
}
