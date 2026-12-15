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

export interface Depot {
  utilisateurs(): Promise<AppUser[]>;
  /** Bons dont le RDV commence dans la plage */
  bonsDansPlage(p: Plage): Promise<WorkOrder[]>;
  evenementsDansPlage(p: Plage): Promise<Evenement[]>;
  /** Absences qui touchent ces jours (du/au en yyyy-mm-dd) */
  absences(du: string, au: string): Promise<Absence[]>;
  /** Bons encore ouverts (pas facturés / payés / annulés), les plus récents d'abord */
  bonsOuverts(limite: number): Promise<WorkOrder[]>;
  bonParNumero(numero: string): Promise<WorkOrder | null>;
  bon(id: string): Promise<WorkOrder | null>;
  majBon(id: string, patch: Partial<WorkOrder>): Promise<void>;
  creerBon(data: Omit<WorkOrder, "id">): Promise<string>;
  bpus(): Promise<Bpu[]>;
  documentsDuBon(workOrderId: string): Promise<Report[]>;
  document(id: string): Promise<Report | null>;
  creerDocument(data: Omit<Report, "id">): Promise<string>;
  majDocument(id: string, patch: Partial<Report>): Promise<void>;
  /** Photo du stockage (chemin Storage), réduite pour Claude ; null si introuvable */
  photo(path: string): Promise<{ mimeType: string; base64: string } | null>;
}
