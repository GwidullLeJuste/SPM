/**
 * « Ma journée » du technicien : ses interventions du jour, celle à faire maintenant, et
 * l'étape suivante (J'y vais, Je commence, Faire l'attestation, Terminé).
 *
 * Les changements de statut suivent les mêmes règles que la montre (`actionPermise`) :
 * « Je commence » = bon planifié qui m'est attribué → en cours ; « Terminé » = bon en cours → terminé.
 * En démo, le service des bons de démo est utilisé tout seul.
 */
import { documentsDuBon } from "@/lib/liens";
import { actionPermise } from "@/lib/montre";
import { updateWorkOrder } from "@/services/workOrders";
import type { Report, WorkOrder } from "@/types/models";

/** Statuts où l'intervention est faite (la suite est administrative) */
const FAIT: WorkOrder["status"][] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
];

export type EtatJour = "fait" | "en_cours" | "a_faire";

export function etatDuBon(wo: Pick<WorkOrder, "status">): EtatJour {
  if (FAIT.includes(wo.status)) return "fait";
  return wo.status === "en_cours" ? "en_cours" : "a_faire";
}

/** Début et fin (exclue) du jour de `now`, heure locale */
function bornesDuJour(now: number): { debut: number; fin: number } {
  const d = new Date(now);
  return {
    debut: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(),
    fin: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(),
  };
}

/** Par heure de rendez-vous ; un bon sans rendez-vous (en cours quand même) passe en tête */
const parHeure = (a: WorkOrder, b: WorkOrder) =>
  (a.rdv?.start ?? -Infinity) - (b.rdv?.start ?? -Infinity) || 0;

/**
 * Mes interventions du jour (faites comprises, sans les annulées), par heure :
 * - celles dont le rendez-vous touche aujourd'hui (commencé hier soir et fini après minuit,
 *   ou sur plusieurs jours, compris) ;
 * - et toute intervention en cours qui m'est attribuée, quelle que soit sa date (oubliée
 *   hier en cours, sans rendez-vous…) : c'est elle que j'ai sur les bras.
 */
export function interventionsDuJour(
  bons: readonly WorkOrder[],
  uid: string,
  now: number,
): WorkOrder[] {
  const { debut, fin } = bornesDuJour(now);
  return bons
    .filter(
      (w) =>
        w.status !== "annule" &&
        w.assignedTo.includes(uid) &&
        (w.status === "en_cours" ||
          (!!w.rdv && w.rdv.start < fin && w.rdv.end > debut)),
    )
    .sort(parHeure);
}

/** L'intervention « maintenant » : celle en cours, sinon la première pas encore faite */
export function interventionCourante(
  duJour: readonly WorkOrder[],
): WorkOrder | null {
  return (
    duJour.find((w) => w.status === "en_cours") ??
    duJour.find((w) => etatDuBon(w) === "a_faire") ??
    null
  );
}

/** Journée vide : la première intervention à faire du prochain jour qui en a une */
export function premiereDuProchainJour(
  bons: readonly WorkOrder[],
  uid: string,
  now: number,
): WorkOrder | null {
  const demain = bornesDuJour(now).fin;
  return (
    bons
      .filter(
        (w) =>
          w.rdv &&
          w.rdv.start >= demain &&
          w.assignedTo.includes(uid) &&
          w.status !== "annule" &&
          etatDuBon(w) !== "fait",
      )
      .sort(parHeure)[0] ?? null
  );
}

/** « 4 interventions, 1 déjà faite » */
export function resumeJournee(duJour: readonly WorkOrder[]): string {
  const n = duJour.length;
  if (!n) return "Aucune intervention aujourd'hui";
  const faites = duJour.filter((w) => etatDuBon(w) === "fait").length;
  const total = `${n} intervention${n > 1 ? "s" : ""}`;
  if (!faites) return total;
  if (n === 1) return `${total}, déjà faite`;
  if (faites === n) return `${total}, toutes faites`;
  return `${total}, ${faites} déjà faite${faites > 1 ? "s" : ""}`;
}

export type Etape =
  | "y_aller"
  | "commencer"
  | "attestation"
  | "finir_attestation"
  | "terminer"
  | "fait";

export type EtapeSuivante = { etape: Etape; attestationId?: string };

const aUneAdresse = (wo: Pick<WorkOrder, "adresse">) =>
  !!(wo.adresse?.rue?.trim() || wo.adresse?.ville?.trim());

/**
 * Le gros bouton de la carte « maintenant » :
 * - pas commencée : « J'y vais » (GPS), puis « Je commence » une fois parti ou à l'heure ;
 * - en cours : « Faire l'attestation » (ou la finir si un brouillon existe) ;
 * - attestation finalisée mais bon encore en cours : « Terminé ».
 */
export function prochaineEtape(
  wo: WorkOrder,
  reports: readonly Report[],
  opts: { now: number; parti: boolean },
): EtapeSuivante {
  const etat = etatDuBon(wo);
  if (etat === "fait") return { etape: "fait" };
  if (etat === "a_faire") {
    const aLHeure = !!wo.rdv && opts.now >= wo.rdv.start;
    return {
      etape:
        opts.parti || aLHeure || !aUneAdresse(wo) ? "commencer" : "y_aller",
    };
  }
  const atts = documentsDuBon(wo, [...reports]).filter(
    (r) => r.type === "attestation",
  );
  const finie = atts.find((r) => r.status !== "brouillon");
  if (finie) return { etape: "terminer", attestationId: finie.id };
  const brouillon = atts[0];
  if (brouillon)
    return { etape: "finir_attestation", attestationId: brouillon.id };
  return { etape: "attestation" };
}

/**
 * Heure de début d'une intervention en cours : celle notée sur l'appareil en appuyant sur
 * « Je commence », sinon la dernière modification du bon (`updatedAt`), mais jamais avant
 * l'heure prévue du rendez-vous. Ce repli est
 * approximatif : commencée sur un autre appareil ou depuis la montre, puis modifiée
 * (photo, note…), l'heure affichée est celle de la dernière modification.
 */
export function heureDebut(
  wo: Pick<WorkOrder, "id" | "status" | "updatedAt" | "rdv">,
  debuts: Readonly<Record<string, number>>,
): number | null {
  if (wo.status !== "en_cours") return null;
  const note = debuts[wo.id];
  if (note != null) return note;
  const debutPrevu = wo.rdv?.start ?? null;
  // Modifié avant l'heure du rendez-vous : on ne peut pas avoir commencé avant, on prend l'heure prévue
  if (debutPrevu != null && (wo.updatedAt == null || wo.updatedAt < debutPrevu))
    return debutPrevu;
  return wo.updatedAt ?? null;
}

/**
 * « Je commence » (bon → en cours) ou « Terminé » (bon → terminé), après la même vérification
 * que pour la montre. Lève une erreur avec le message à afficher si ce n'est pas permis.
 */
export async function changerStatutIntervention(
  wo: WorkOrder,
  action: "commencer" | "terminer",
  uid: string,
): Promise<void> {
  const refus = actionPermise(
    { type: action, bonId: wo.id },
    { uid, role: "ouvrier", bons: [wo], commandes: [] },
  );
  if (refus) throw new Error(refus);
  await updateWorkOrder(wo.id, {
    status: action === "commencer" ? "en_cours" : "termine",
  });
}
