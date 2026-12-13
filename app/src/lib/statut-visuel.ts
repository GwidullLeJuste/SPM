/**
 * Icône d'état affichée à droite des lignes (attestations, devis, BT, factures) :
 * une couleur, un pictogramme et un mot court, pour voir l'état d'un coup d'œil.
 */
import type { Icons } from "@/components/ui/icon";
import type {
  CommandeStatut,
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
  facture: { ton: "success", libelle: "Facturé", picto: "euro" },
  annule: { ton: "neutral", libelle: "Annulé", picto: "refuse" },
};

export const statutDocument = (s: Report["status"]): StatutVisuel =>
  DOCUMENT[s] ?? DOCUMENT.brouillon;
const ACCEPTE: StatutVisuel = {
  ton: "success",
  libelle: "Accepté",
  picto: "check",
};
/** État d'un document, « Accepté » pour un devis que le bailleur a accepté */
export const statutDocumentDe = (
  r: Pick<Report, "status" | "type" | "accepteLe">,
): StatutVisuel =>
  r.type === "devis" && r.accepteLe ? ACCEPTE : statutDocument(r.status);
export const statutFactureVisuel = (s: ExpenseStatus): StatutVisuel =>
  FACTURE[s] ?? FACTURE.a_traiter;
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
