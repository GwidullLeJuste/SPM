/** Recherche dans la liste de tous les bons (onglet BT de Documents). */
import type { WorkOrder } from "@/types/models";

import { normalizeSearch } from "./annuaire";
import { STATUS_LABELS } from "./format";

/** Texte de recherche d'un bon : n°, bailleur, résidence, adresse, locataire (nom et tél.), objet, statut, notes. */
export function texteBon(w: WorkOrder): string {
  const tel = (w.locataire?.telephone ?? "").replace(/\D/g, "");
  return normalizeSearch(
    w.numeroBon,
    w.bailleur,
    w.residence,
    w.adresse?.rue,
    w.adresse?.codePostal,
    w.adresse?.ville,
    w.locataire?.nom,
    tel,
    w.contactSurPlace?.nom,
    w.objet,
    STATUS_LABELS[w.status],
    w.notes,
  );
}

/** Garde les bons qui contiennent tous les mots cherchés (accents et majuscules ignorés ; espaces ignorés dans les n° de tél.). */
export function filtrerBons(bons: WorkOrder[], q: string): WorkOrder[] {
  const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
  if (!words.length) return bons;
  const chiffres = q.replace(/\D/g, "");
  return bons.filter((w) => {
    const t = texteBon(w);
    return (
      words.every((m) => t.includes(m)) ||
      (chiffres.length >= 6 && t.replace(/\s/g, "").includes(chiffres))
    );
  });
}
