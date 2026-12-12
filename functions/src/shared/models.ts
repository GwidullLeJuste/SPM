/**
 * CONTRAT DE DONNÉES PARTAGÉ — SPM Bons de travaux
 *
 * Ce fichier est la source de vérité du modèle de données.
 * Une copie identique existe dans functions/src/shared/models.ts : toute
 * modification doit être répercutée dans les deux fichiers.
 *
 * Collections Firestore :
 *   users/{uid}            -> AppUser
 *   workOrders/{id}        -> WorkOrder         (bons de travaux)
 *   reports/{id}           -> Report            (attestations / comptes rendus & devis)
 *   bailleurs/{id}         -> Bailleur          (liste des bailleurs sociaux)
 *   contacts/{id}          -> Contact           (annuaire : locataires, résidences, gestionnaires…)
 *
 * Firebase Storage :
 *   sources/{workOrderId}/{fileName}     fichier d'origine du bon (PDF / photo)
 *   reports/{reportId}/report.pdf        PDF généré de l'attestation / du devis
 *   reports/{reportId}/photos/{n}.jpg    photos jointes
 *   uploads/{uid}/{timestamp}-{fileName} fichier temporaire envoyé pour extraction
 *
 * Google Drive (Drive partagé "SPM Interventions") — voir DRIVE_LAYOUT ci-dessous.
 */

/** Rôles applicatifs, stockés en custom claim Firebase Auth `role` ET dans users/{uid}.role */
export type Role = 'admin' | 'ouvrier' | 'secretaire';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  phone?: string;
  /** Couleur d'affichage dans le calendrier (hex) */
  color?: string;
  active: boolean;
  createdAt: number; // epoch ms
  invitedBy?: string; // uid admin
}

/** Type de lieu d'intervention : sans locataire si logement vide ou parties communes */
export type LieuType = 'logement_occupe' | 'logement_vide' | 'parties_communes';

export type WorkOrderStatus =
  | 'a_planifier' // reçu, pas encore de RDV
  | 'planifie' // RDV fixé
  | 'en_cours'
  | 'termine' // intervention faite, attestation à rédiger / rédigée
  | 'devis_a_faire' // nécessite un devis
  | 'facture' // traité par le secrétariat
  | 'annule';

export interface Locataire {
  nom: string;
  telephone?: string;
}

export interface Adresse {
  rue: string; // ex: "12 avenue des Fleurs, Bât B, Apt 34"
  codePostal?: string;
  ville: string; // sert de "secteur d'intervention" pour le tri
}

/** Champs extraits automatiquement d'un PDF / d'une photo (bon de travaux ou devis) */
export interface ExtractedFields {
  numeroBon?: string;
  bailleur?: string;
  residence?: string;
  adresse?: Partial<Adresse>;
  locataire?: Locataire | null; // null = pas de locataire (logement vide / parties communes)
  lieuType?: LieuType;
  objet?: string; // objet de l'intervention
  dateEmission?: string; // ISO yyyy-mm-dd
  delaiJours?: number; // durée d'exécution en jours
  dateEcheance?: string; // ISO yyyy-mm-dd si indiquée explicitement
  /** Niveau de confiance global 0..1 renvoyé par l'extraction */
  confidence?: number;
  /** Remarques de l'extracteur (champs illisibles, ambiguïtés) */
  warnings?: string[];
}

export interface CalendarSlot {
  start: number; // epoch ms
  end: number; // epoch ms
}

export interface WorkOrder {
  id: string;
  numeroBon: string;
  bailleur: string;
  residence: string;
  adresse: Adresse;
  lieuType: LieuType;
  locataire: Locataire | null;
  objet: string;
  dateEmission: string; // ISO yyyy-mm-dd (date de réception/émission du bon)
  delaiJours: number | null; // durée d'exécution
  dateEcheance: string | null; // ISO yyyy-mm-dd = dateEmission + delaiJours (ou explicite)
  status: WorkOrderStatus;
  assignedTo: string[]; // uids ouvriers
  rdv: CalendarSlot | null;
  notes?: string;
  /** Chemin Storage du fichier d'origine */
  sourceFilePath?: string;
  /** ID du dossier Google Drive du bon (renseigné par la Cloud Function) */
  driveFolderId?: string;
  driveFolderUrl?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type ReportType = 'attestation' | 'devis';

export interface ReportLine {
  code?: string; // code BPU éventuel
  designation: string;
  quantite: number;
  unite?: string; // u, ml, m2, h, forfait
  prixUnitaireHT: number;
}

export interface Report {
  id: string;
  type: ReportType;
  workOrderId: string | null; // un devis peut exister sans bon
  /** Copie des infos du bon au moment de la rédaction (pré-remplies) */
  numeroBon: string;
  bailleur: string;
  residence: string;
  adresse: Adresse;
  lieuType: LieuType;
  locataire: Locataire | null;
  objet: string;
  dateIntervention: string; // ISO yyyy-mm-dd
  constat: string; // constat / description
  travauxRealises: string; // attestation : travaux effectués ; devis : travaux proposés
  lignes: ReportLine[];
  tauxTVA: number; // ex 10
  totalHT: number;
  totalTTC: number;
  photoPaths: string[]; // chemins Storage
  signatureLocataire?: string; // data URI PNG (optionnel)
  pdfPath?: string; // chemin Storage du PDF généré
  driveFileId?: string;
  driveFileUrl?: string;
  status: 'brouillon' | 'finalise' | 'envoye';
  authorId: string;
  createdAt: number;
  updatedAt: number;
}

export interface Bailleur {
  id: string;
  nom: string;
  /** Délai d'exécution par défaut en jours si le bon ne l'indique pas */
  delaiDefautJours?: number;
}

/**
 * Organisation du Google Drive (lisible par les secrétaires) :
 *
 *   SPM Interventions/                       (Drive partagé, ID = env DRIVE_ROOT_FOLDER_ID)
 *     <Bailleur>/
 *       <Année>/
 *         <N°Bon> - <Résidence> - <Ville>/
 *           BT_<N°Bon>.<ext>                  fichier d'origine du bon
 *           Attestation_<N°Bon>_<yyyy-mm-dd>.pdf
 *           Devis_<N°Bon>_<yyyy-mm-dd>.pdf
 *           Photos/
 *     Devis sans bon/<Année>/Devis_<Résidence>_<yyyy-mm-dd>.pdf
 *     Suivi SPM (Google Sheet)  une ligne par bon : statut, échéance, liens
 */
export const DRIVE_LAYOUT = {
  rootName: 'SPM Interventions',
  devisSansBon: 'Devis sans bon',
  photosFolder: 'Photos',
  suiviSheetName: 'Suivi SPM',
} as const;

/** Noms des Cloud Functions callable (région europe-west1) */
export const FUNCTIONS = {
  extractDocument: 'extractDocument', // (ExtractRequest) => ExtractedFields
  inviteUser: 'inviteUser', // (InviteRequest) => { uid }
  updateUser: 'updateUser', // (UpdateUserRequest) => { ok: true }
  resendInvite: 'resendInvite', // ({ uid }) => { ok: true }
} as const;

export const FUNCTIONS_REGION = 'europe-west1';

export interface ExtractRequest {
  /** Chemin Storage du fichier préalablement uploadé dans uploads/{uid}/... */
  storagePath: string;
  mimeType: string; // application/pdf | image/jpeg | image/png | image/heic
  kind: 'bon' | 'devis';
}

export interface InviteRequest {
  email: string;
  displayName: string;
  role: Role;
  phone?: string;
}

export interface UpdateUserRequest {
  uid: string;
  role?: Role;
  active?: boolean;
  displayName?: string;
  phone?: string;
  color?: string;
}

/* ------------------------------------------------------------------ */
/* ANNUAIRE (repris de l'« Annuaire SPM » existant)                     */
/* Collection Firestore : contacts/{id} -> Contact                      */
/* Storage : annuaire/{contactId}/{fileName}.pdf                        */
/* ------------------------------------------------------------------ */

export type ContactCategory = 'Locataires' | 'Résidences' | 'Gestionnaires' | 'Fournisseurs' | 'BPU';

export interface ContactPhone {
  label: string; // "Appeler", "Gardien", "Fixe"…
  numero: string; // "06 12 34 56 78"
}

export interface AccessCode {
  label: string; // "Bât A", "Portillon piéton"
  code: string; // "9178"
}

/** Document rangé dans une fiche. Jamais d'attestation dans l'annuaire. */
export interface ContactDoc {
  type: 'BT' | 'Devis' | 'BPU' | 'Autre';
  numero: string; // "BT 2026 124537"
  date?: string; // ISO yyyy-mm-dd
  objet?: string;
  storagePath: string;
  workOrderId?: string;
  reportId?: string;
}

export interface Contact {
  id: string;
  cat: ContactCategory;
  nom: string;
  /** Identité de la fiche uniquement (agence, bât/étage/logt, gestionnaire, gardien…). Jamais d'historique d'interventions. */
  sub: string;
  adresse: string; // adresse complète "12 av X, 06400 Cannes"
  ville: string;
  bailleur?: string;
  residence?: string; // nom de la résidence (pour un locataire)
  residenceContactId?: string;
  gestionnaireContactId?: string;
  tels: ContactPhone[];
  mail?: string;
  codes: AccessCode[];
  docs: ContactDoc[];
  /** Champ normalisé (minuscules sans accents) pour la recherche : nom, sub, adresse, téléphones, codes, n° de docs */
  searchText: string;
  createdAt: number;
  updatedAt: number;
}
