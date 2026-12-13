/**
 * Suite d'un devis une fois validé : réponse du bailleur, travaux, facturation, paiement.
 * « Facturé » et « Payé » sont réservés au patron et aux secrétaires (règles Firestore aussi).
 */
import type { Report, SuiteDevis } from "@/types/models";

export const SUITES_DEVIS: readonly { id: SuiteDevis; libelle: string }[] = [
  { id: "accepte", libelle: "Accepté par le bailleur" },
  { id: "refuse", libelle: "Refusé par le bailleur" },
  { id: "travaux_faits", libelle: "Travaux faits" },
  { id: "facture", libelle: "Facturé" },
  { id: "paye", libelle: "Payé" },
];

/** Étapes que seuls le patron et les secrétaires posent ou retirent */
export const SUITES_RESERVEES: readonly SuiteDevis[] = ["facture", "paye"];

/** Suite actuelle (les devis acceptés avant ce champ n'ont que accepteLe) */
export function suiteDe(
  r: Pick<Report, "type" | "suiteDevis" | "accepteLe">,
): SuiteDevis | null {
  if (r.type !== "devis") return null;
  return r.suiteDevis ?? (r.accepteLe ? "accepte" : null);
}

/** Le bailleur a dit oui (et la suite n'est pas revenue en arrière) */
export const devisAccepte = (
  r: Pick<Report, "type" | "suiteDevis" | "accepteLe">,
): boolean => {
  const s = suiteDe(r);
  return s !== null && s !== "refuse";
};

/** Champs à enregistrer pour passer à une étape (null = en attente de réponse) */
export function patchSuite(
  r: Pick<Report, "accepteLe">,
  suite: SuiteDevis | null,
  maintenant = Date.now(),
): Pick<Report, "suiteDevis" | "suiteDevisLe" | "accepteLe"> {
  const accepte = suite !== null && suite !== "refuse";
  return {
    suiteDevis: suite,
    suiteDevisLe: suite ? maintenant : null,
    accepteLe: accepte ? (r.accepteLe ?? maintenant) : null,
  };
}

/** Peut-on passer de l'étape actuelle à celle-ci ? */
export function peutPoserSuite(
  editeur: boolean,
  avant: SuiteDevis | null,
  apres: SuiteDevis | null,
): boolean {
  if (editeur) return true;
  const reservee = (s: SuiteDevis | null) =>
    s !== null && SUITES_RESERVEES.includes(s);
  return !reservee(avant) && !reservee(apres);
}
