/**
 * Recherche d'une intervention du planning pour rattacher une commande
 * (n° de bon, locataire, résidence, date).
 */
import { normalizeSearch } from "@/lib/annuaire";
import type { PlanningLien } from "@/types/models";

/** Nombre de lignes montrées sous le champ */
export const MAX_RESULTATS_RDV = 6;

/** Texte où l'on cherche : libellé (date, n° de bon, résidence) et référence (locataire) */
const texteLien = (l: PlanningLien) =>
  // « BT 2026 143669 » se trouve aussi en tapant « 143669 » ou « 2026143669 »
  normalizeSearch(l.libelle, l.reference, l.libelle.replace(/\s+/g, ""));

/**
 * Interventions dont le texte contient tous les mots tapés, dans l'ordre reçu
 * (prochaines d'abord). Sans recherche : les prochaines.
 */
export function chercherLiens(
  liens: readonly PlanningLien[],
  recherche: string,
): { resultats: PlanningLien[]; total: number } {
  const mots = normalizeSearch(recherche).split(/\s+/).filter(Boolean);
  const trouves = mots.length
    ? liens.filter((l) => {
        const t = texteLien(l);
        return mots.every((m) => t.includes(m));
      })
    : liens;
  return {
    resultats: trouves.slice(0, MAX_RESULTATS_RDV),
    total: trouves.length,
  };
}
