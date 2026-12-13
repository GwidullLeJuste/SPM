/**
 * Retour chez le client (SAV, reste à faire) : rendez-vous de l'agenda relié à un bon déjà
 * passé. Le premier passage reste tel quel ; la nouvelle attestation se range sur le même bon.
 */
import { normalizeSearch } from "@/lib/annuaire";
import { bonRef, locataireLabel } from "@/lib/bonLabels";
import { bonSearchText } from "@/lib/bonPicker";
import { formatAdresse } from "@/lib/format";
import type { Report, WorkOrder } from "@/types/models";

/** Bons où l'on est déjà passé */
const PASSES: readonly WorkOrder["status"][] = [
  "en_cours",
  "termine",
  "devis_a_faire",
  "a_regulariser",
  "facture",
  "paye",
];

export type BonSav = {
  wo: WorkOrder;
  /** Dernière attestation : « Il reste à faire » */
  resteAFaire: string | null;
};

/** Bons pour un retour : ceux où il reste à faire d'abord, puis les plus récents */
export function bonsPourSav(
  bons: readonly WorkOrder[],
  reports: readonly Report[],
  q = "",
): BonSav[] {
  const derniere = new Map<string, Report>();
  for (const r of reports) {
    if (r.type !== "attestation" || !r.workOrderId) continue;
    const d = derniere.get(r.workOrderId);
    if (!d || r.dateIntervention > d.dateIntervention)
      derniere.set(r.workOrderId, r);
  }
  const mots = normalizeSearch(q).split(/\s+/).filter(Boolean);
  const quand = (w: WorkOrder) => w.rdv?.start ?? w.updatedAt;
  return bons
    .filter((w) => PASSES.includes(w.status) || derniere.has(w.id))
    .filter((w) => w.status !== "annule")
    .filter((w) => mots.every((m) => bonSearchText(w).includes(m)))
    .map((wo) => {
      const r = derniere.get(wo.id);
      return {
        wo,
        resteAFaire:
          r?.etatIntervention === "a_reprendre"
            ? r.resteAFaire?.trim() || "Intervention à reprendre"
            : null,
      };
    })
    .sort(
      (a, b) =>
        Number(!!b.resteAFaire) - Number(!!a.resteAFaire) ||
        quand(b.wo) - quand(a.wo),
    );
}

/** Événement pré-rempli pour le retour */
export function evenementSav(b: BonSav) {
  const w = b.wo;
  return {
    titre: ["SAV", bonRef(w), w.residence || locataireLabel(w)]
      .filter(Boolean)
      .join(" · "),
    lieu: formatAdresse(w.adresse),
    notes: [b.resteAFaire ? `Reste à faire : ${b.resteAFaire}` : "", w.objet]
      .filter(Boolean)
      .join("\n"),
    workOrderId: w.id,
    sav: true,
  };
}
