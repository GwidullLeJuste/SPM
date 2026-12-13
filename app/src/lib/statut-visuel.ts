/**
 * Icône d'état affichée à droite des lignes (attestations, devis, BT, factures) :
 * une couleur, un pictogramme et un mot court, pour voir l'état d'un coup d'œil.
 */
import { suiteDe } from "@/lib/suite-devis";
import type { Icons } from "@/components/ui/icon";
import type {
  CommandeStatut,
  SuiteDevis,
  ExpenseStatus,
  Report,
  WorkOrderStatus,
} from "@/types/models";

export type TonStatut =
  | "warning"
  | "primary"
  | "success"
  | "danger"
  | "neutral";

export type StatutVisuel = {
  ton: TonStatut;
  libelle: string;
  picto: keyof typeof Icons;
};

const DOCUMENT: Record<Report["status"], StatutVisuel> = {
  brouillon: { ton: "warning", libelle: "Brouillon", picto: "brouillon" },
  finalise: { ton: "primary", libelle: "Validé", picto: "check" },
  envoye: { ton: "success", libelle: "Envoyé", picto: "envoye" },
};

const FACTURE: Record<ExpenseStatus, StatutVisuel> = {
  a_traiter: { ton: "warning", libelle: "À traiter", picto: "aTraiter" },
  valide: { ton: "success", libelle: "Validée", picto: "check" },
  rembourse: { ton: "success", libelle: "Remboursée", picto: "euro" },
  refuse: { ton: "danger", libelle: "Refusée", picto: "refuse" },
};

const BON: Record<WorkOrderStatus, StatutVisuel> = {
  a_planifier: { ton: "danger", libelle: "À planifier", picto: "aTraiter" },
  planifie: { ton: "primary", libelle: "Planifié", picto: "calendar" },
  en_cours: { ton: "warning", libelle: "En cours", picto: "enCours" },
  termine: { ton: "success", libelle: "Terminé", picto: "check" },
  devis_a_faire: {
    ton: "primary",
    libelle: "Devis à faire",
    picto: "brouillon",
  },
  a_regulariser: {
    ton: "danger",
    libelle: "À régulariser",
    picto: "brouillon",
  },
  facture: { ton: "warning", libelle: "Facturé", picto: "euro" },
  paye: { ton: "success", libelle: "Payé", picto: "euro" },
  annule: { ton: "neutral", libelle: "Annulé", picto: "refuse" },
};

export const statutDocument = (s: Report["status"]): StatutVisuel =>
  DOCUMENT[s] ?? DOCUMENT.brouillon;
const SUITE: Record<SuiteDevis, StatutVisuel> = {
  accepte: { ton: "success", libelle: "Accepté", picto: "check" },
  refuse: { ton: "danger", libelle: "Refusé", picto: "refuse" },
  travaux_faits: {
    ton: "primary",
    libelle: "Travaux faits",
    picto: "enCours",
  },
  facture: { ton: "warning", libelle: "Facturé", picto: "euro" },
  paye: { ton: "success", libelle: "Payé", picto: "euro" },
};
export const statutSuiteDevis = (s: SuiteDevis): StatutVisuel => SUITE[s];
/** État d'un document ; pour un devis validé, la suite donnée (accepté, payé…) */
export const statutDocumentDe = (
  r: Pick<Report, "status" | "type" | "accepteLe" | "suiteDevis">,
): StatutVisuel => {
  const suite = r.status === "brouillon" ? null : suiteDe(r);
  return suite ? SUITE[suite] : statutDocument(r.status);
};
export const statutFactureVisuel = (s: ExpenseStatus): StatutVisuel =>
  FACTURE[s] ?? FACTURE.a_traiter;
/** États d'un bon, dans l'ordre du filtre « État » */
export const ETATS_BON = Object.keys(BON) as WorkOrderStatus[];

export const statutBon = (s: WorkOrderStatus): StatutVisuel =>
  BON[s] ?? BON.a_planifier;

const COMMANDE: Record<CommandeStatut, StatutVisuel> = {
  a_commander: { ton: "warning", libelle: "À commander", picto: "aTraiter" },
  commandee: { ton: "primary", libelle: "Commandée", picto: "envoye" },
  a_recuperer: { ton: "danger", libelle: "À récupérer", picto: "location" },
  recuperee: { ton: "success", libelle: "Récupérée", picto: "check" },
};

export const statutCommande = (s: CommandeStatut): StatutVisuel =>
  COMMANDE[s] ?? COMMANDE.a_commander;
