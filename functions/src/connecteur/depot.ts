/**
 * Accès aux données du connecteur Claude. Deux versions :
 *  - depot-firestore.ts : la vraie base (Cloud Function) ;
 *  - depot-demo.ts      : des données inventées, en mémoire (tests, démo sans base).
 * Les outils (outils.ts) ne parlent qu'à cette interface.
 */
import type {
  Absence,
  AppUser,
  Bpu,
  Evenement,
  Report,
  WorkOrder,
} from "../partage/models";

export type Plage = { debut: number; fin: number };

/** Une photo prête à montrer à Claude (déjà réduite). */
export type Photo = { legende: string; mimeType: string; base64: string };

/** Signalement envoyé depuis l'appli (collection retours ; même forme que app/src/types/models.ts). */
export type Signalement = {
  id: string;
  type: "bug" | "modification";
  texte: string;
  photo?: string | null;
  auteurUid: string;
  auteurNom: string;
  createdAt: number;
  statut: "nouveau" | "vu" | "fait" | "refuse";
  reponse?: string | null;
  traiteLe?: number | null;
  contexte?: { plateforme?: string; appareil?: string; version?: string };
};

export interface Depot {
  utilisateurs(): Promise<AppUser[]>;
  /** Bons dont le RDV commence dans la plage */
  bonsDansPlage(p: Plage): Promise<WorkOrder[]>;
  evenementsDansPlage(p: Plage): Promise<Evenement[]>;
  /**
   * Absences qui touchent ces jours (du/au en yyyy-mm-dd). Motif (congés / maladie) seulement
   * si `avecMotif` (bureau) : c'est une donnée de santé, rangée dans absencesPrive.
   */
  absences(du: string, au: string, avecMotif?: boolean): Promise<Absence[]>;
  /** Bons encore ouverts (pas facturés / payés / annulés), les plus récents d'abord */
  bonsOuverts(limite: number): Promise<WorkOrder[]>;
  /** Bons portant ce n° (plusieurs si deux bailleurs ont le même n°), 5 au plus */
  bonsParNumero(numero: string): Promise<WorkOrder[]>;
  bon(id: string): Promise<WorkOrder | null>;
  /**
   * `version` : updatedAt lu juste avant ; si le bon a changé entre-temps (appli), rien
   * n'est écrit et l'erreur ModifieEntreTemps est levée.
   */
  majBon(id: string, patch: Partial<WorkOrder>, version?: number): Promise<void>;
  creerBon(data: Omit<WorkOrder, "id">): Promise<string>;
  bpus(): Promise<Bpu[]>;
  documentsDuBon(workOrderId: string): Promise<Report[]>;
  document(id: string): Promise<Report | null>;
  /** Devis : reçoit son n° en même temps (compteurs/devis), comme dans l'appli ; sans n° si le compteur n'est pas réglé */
  creerDocument(data: Omit<Report, "id">): Promise<string>;
  /** `garderPrix` (technicien) : un prix déjà posé sur la même ligne n'est pas remplacé */
  majDocument(id: string, patch: Partial<Report>, version?: number, garderPrix?: boolean): Promise<void>;
  /** Signalements (bug, modification) envoyés depuis l'appli, les plus récents d'abord */
  signalements(limite: number): Promise<Signalement[]>;
  signalement(id: string): Promise<Signalement | null>;
  majSignalement(id: string, patch: Pick<Signalement, "statut" | "reponse" | "traiteLe">): Promise<void>;
  /** Photo du stockage (reports/… ou retours/…), réduite pour Claude ; null si introuvable */
  photo(path: string): Promise<{ mimeType: string; base64: string } | null>;
}

/** Modifié dans l'appli entre la lecture et l'écriture : rien n'a été écrit. */
export class ModifieEntreTemps extends Error {
  constructor() {
    super("Modifié dans l'appli entre-temps : rien n'a été enregistré. Refais l'aperçu et redemande l'accord.");
  }
}
