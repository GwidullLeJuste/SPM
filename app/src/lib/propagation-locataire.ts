/**
 * Fiche locataire modifiée dans l'annuaire : reporte le nouveau nom et le nouveau téléphone
 * sur ses bons (et donc le planning), ses brouillons et ses attestations / devis pas encore envoyés.
 * Les documents déjà envoyés au bailleur ne changent pas.
 */
import { interventionsDeFiche, type DocFiche } from "@/lib/annuaire-auto";
import type { Contact, Locataire, WorkOrder } from "@/types/models";

const chiffres = (t?: string | null) => (t ?? "").replace(/\D/g, "");

/** Le locataire d'un bon ou d'un document, avec les infos de la fiche modifiée ; null si rien ne change. */
export function locataireMisAJour(
  actuel: Locataire | null | undefined,
  avant: Contact,
  apres: Contact,
): Locataire | null {
  if (!actuel?.nom) return null;
  const nom =
    avant.nom.trim() !== apres.nom.trim() ? apres.nom.trim() : actuel.nom;
  let telephone = actuel.telephone;
  const tel = chiffres(actuel.telephone);
  const i = tel ? avant.tels.findIndex((t) => chiffres(t.numero) === tel) : -1;
  if (i >= 0) {
    // Le numéro venait de la fiche : on prend le numéro à la même place, ou le premier s'il a été retiré
    const encore = apres.tels.some((t) => chiffres(t.numero) === tel);
    if (!encore) telephone = (apres.tels[i] ?? apres.tels[0])?.numero;
  } else if (!tel) {
    telephone = apres.tels[0]?.numero;
  }
  const res: Locataire = { nom, ...(telephone ? { telephone } : {}) };
  if (
    res.nom === actuel.nom &&
    (res.telephone ?? "") === (actuel.telephone ?? "")
  )
    return null;
  return res;
}

type MajLocataire = {
  bons: { id: string; locataire: Locataire }[];
  docs: { id: string; locataire: Locataire }[];
};

export function planPropagation<
  R extends DocFiche & { status: string; signature?: unknown },
>(
  avant: Contact,
  apres: Contact,
  bons: readonly WorkOrder[],
  docs: readonly R[],
  /** Patron / secrétaire : aussi les documents validés pas encore envoyés */
  editeur = false,
): MajLocataire {
  if (avant.cat !== "Locataires") return { bons: [], docs: [] };
  const lies = interventionsDeFiche(avant, bons, docs);
  const out: MajLocataire = { bons: [], docs: [] };
  for (const w of lies.bons) {
    if (w.status === "facture" || w.status === "paye" || w.status === "annule")
      continue;
    const l = locataireMisAJour(w.locataire, avant, apres);
    if (l) out.bons.push({ id: w.id, locataire: l });
  }
  for (const r of lies.docs) {
    if (r.status === "envoye") continue;
    // Technicien : jamais un document validé ou signé (règles : brouillon non signé)
    if (!editeur && (r.status !== "brouillon" || r.signature)) continue;
    const l = locataireMisAJour(r.locataire, avant, apres);
    if (l) out.docs.push({ id: r.id, locataire: l });
  }
  return out;
}
