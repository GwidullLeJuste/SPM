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
 *   expenses/{id}          -> Expense           (notes de frais / tickets de caisse)
 *
 * Firebase Storage :
 *   sources/{workOrderId}/{fileName}     fichier d'origine du bon (PDF / photo)
 *   reports/{reportId}/report.pdf        PDF généré de l'attestation / du devis
 *   reports/{reportId}/photos/{n}.jpg    photos jointes
 *
 * Google Drive (Drive partagé "SPM Interventions") — voir DRIVE_LAYOUT ci-dessous.
 */

/** Rôles applicatifs, stockés en custom claim Firebase Auth `role` ET dans users/{uid}.role */
export type Role = "admin" | "ouvrier" | "secretaire";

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
  /** Technicien qui a les mêmes droits qu'une secrétaire (planning, documents, factures) */
  droitsSecretaire?: boolean;
  /**
   * Patron (rôle admin, mêmes droits) qui travaille sur le terrain : affiché « Technicien »
   * et suivi comme les techniciens (interventions sans attestation, brouillons)
   */
  technicien?: boolean;
  /**
   * Patron (rôle admin, mêmes droits) qui travaille au bureau : affiché « Secrétaire »
   * et sans les écrans de terrain (Samantha)
   */
  afficheSecretaire?: boolean;
  /** Photo de profil (adresse de users/{uid}/photo.jpg dans Storage), montrée dans les pastilles */
  photo?: string;
  /** Mot de passe temporaire donné par un patron : à remplacer à la prochaine connexion */
  mdpTemporaire?: boolean;
}

/** Type de lieu d'intervention : sans locataire si logement vide ou parties communes */
export type LieuType = "logement_occupe" | "logement_vide" | "parties_communes";

export type WorkOrderStatus =
  | "a_planifier" // reçu, pas encore de RDV
  | "planifie" // RDV fixé
  | "en_cours"
  | "termine" // intervention faite, attestation à rédiger / rédigée
  | "devis_a_faire" // nécessite un devis
  | "a_regulariser" // le bailleur doit renvoyer le bon avec d'autres codes BPU
  | "facture" // traité par le secrétariat
  | "paye" // réglé par le bailleur
  | "annule";

export interface Locataire {
  nom: string;
  telephone?: string;
}

export interface Adresse {
  rue: string; // ex: "12 avenue des Fleurs, Bât B, Apt 34"
  codePostal?: string;
  ville: string; // sert de "secteur d'intervention" pour le tri
}

/** Champs extraits automatiquement d'un PDF / d'une photo (bon de travaux ou devis).
 *  Lecture 100 % sur le téléphone, sans IA : OCR ML Kit + règles par bailleur (app/src/lib/bonParser). */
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

/** Gestionnaire (ou émetteur) de la résidence, trouvé dans l'annuaire. */
export interface ContactSurPlace {
  nom: string;
  role: "Gestionnaire" | "Émetteur";
  telephone?: string;
  mail?: string;
  residence?: string;
  contactId?: string;
}

export interface WorkOrder {
  id: string;
  numeroBon: string;
  bailleur: string;
  residence: string;
  adresse: Adresse;
  lieuType: LieuType;
  locataire: Locataire | null;
  /** Urgence sans bon de travaux (SMS, mail ou appel du gestionnaire) : numeroBon généré « URG-… » */
  urgence?: boolean;
  /** Gestionnaire de la résidence (copie au moment du rendez-vous, avec ou sans locataire) */
  contactSurPlace?: ContactSurPlace | null;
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
  /** Champs serveur (Cloud Function Drive) — jamais écrits par l'app */
  driveSourceFileId?: string;
  driveSourceFilePath?: string;
  createdBy: string;
  createdAt: number;
  /** uid de la dernière personne qui a modifié le bon (notifications) */
  updatedBy?: string;
  updatedAt: number;
}

export type ReportType = "attestation" | "devis";

export interface ReportLine {
  code?: string; // code BPU éventuel
  designation: string;
  quantite: number;
  unite?: string; // u, ml, m2, h, forfait
  prixUnitaireHT: number;
  /** Devis : poste (n° dans Report.postes) auquel la ligne appartient */
  poste?: number;
}

/** Devis : un poste de travaux (titre en gras + description), suivi de ses lignes BPU */
export interface DevisPoste {
  titre: string;
  description: string;
}

/* ------------------------------------------------------------------ */
/* BPU (bordereaux de prix unitaires) par bailleur                      */
/* Collection Firestore : bpu/{id} -> Bpu (ex. erilia-2027)             */
/* ------------------------------------------------------------------ */
export interface BpuLine {
  code: string; // ex. ME2-7 (vide si le BPU n'en donne pas)
  designation: string;
  unite: string; // U, FOR, M2, ML, H, %…
  prixHT: number | null; // null pour une ligne en pourcentage
  pourcent?: number; // majoration en % (ligne sans prix)
  section?: string;
}

export interface Bpu {
  id: string;
  bailleur: string;
  nom: string; // « Nouveau BPU Erilia 2027 »
  lignes: BpuLine[];
  /** Lu automatiquement depuis un PDF à la mise en page difficile : à vérifier */
  aVerifier?: boolean;
}

/** Une mesure relevée (fenêtre, volet… remplacé), en cm */
export interface Mesure {
  element: string;
  largeur?: string;
  hauteur?: string;
  note?: string;
}

/** Photo d'une attestation : défaut déjà présent, avant ou après l'intervention. */
export type PhotoKind = "defaut" | "avant" | "apres";

export interface ReportPhoto {
  /** Légende (devis : « état actuel du volet de la cuisine ») */
  legende?: string;
  path: string; // chemin Storage reports/{id}/photos/…
  kind: PhotoKind;
  takenAt: number;
}

/** Qui signe l'attestation */
export type Signataire = "locataire" | "gestionnaire" | "autre";

export interface ReportSignature {
  signataire: Signataire;
  nom: string;
  /** Qualité de la personne (« Gardien », « Voisin »…) ; pour un locataire ou un gestionnaire, repris du rôle */
  qualite?: string;
  telephone?: string;
  mail?: string;
  /** Signature dessinée : image SVG en data URI */
  image: string;
  signedAt: number;
}

/** Signature de l'ouvrier qui a fait l'intervention */
export interface IntervenantSignature {
  uid: string;
  nom: string;
  /** Signature dessinée : image SVG en data URI (null tant qu'il n'a pas signé) */
  image: string | null;
  signedAt: number | null;
}

export interface Report {
  id: string;
  type: ReportType;
  workOrderId: string | null; // un devis peut exister sans bon
  /** Fiche de l'annuaire d'où vient le document (devis fait depuis l'annuaire) */
  contactId?: string | null;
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
  /** Défauts déjà présents avant l'intervention (ex. rideau déjà cassé) */
  defautsConstates?: string;
  /** Photos classées (défauts, avant, après) ; photoPaths reprend tous les chemins */
  photos?: ReportPhoto[];
  /** Gestionnaire de la résidence au moment de l'attestation */
  gestionnaire?: ContactSurPlace | null;
  /** Intervention terminée, ou ce qu'il reste à faire */
  etatIntervention?: "terminee" | "a_reprendre";
  resteAFaire?: string;
  /** Mesures relevées (menuiserie, volet… remplacé) */
  mesures?: Mesure[];
  /** Devis : numéro (ex. D29855) */
  numeroDevis?: string;
  /** Devis : postes de travaux */
  postes?: DevisPoste[];
  /** Bâtiment / escalier / étage, et logement (n°, porte, type) */
  batiment?: string;
  logement?: string;
  /** BPU utilisé pour les lignes (codes et prix) */
  bpuId?: string;
  /** Signature de la personne présente (locataire, gestionnaire ou autre) */
  signature?: ReportSignature | null;
  /** Ouvrier qui a fait l'intervention, et sa signature */
  intervenant?: IntervenantSignature | null;
  photoPaths: string[]; // chemins Storage
  signatureLocataire?: string; // data URI PNG (optionnel)
  pdfPath?: string; // chemin Storage du PDF généré
  driveFileId?: string;
  driveFileUrl?: string;
  /** Champ serveur : MD5 du dernier PDF copié dans le Drive */
  drivePdfMd5?: string;
  status: "brouillon" | "finalise" | "envoye";
  authorId: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * Ancienne version d'un document (reports/{id}/versions/{versionId}),
 * gardée à chaque modification ; lisible par le patron et les secrétaires seulement.
 */
export interface ReportVersion {
  id: string;
  reportId: string;
  /** État du document à ce moment-là */
  data: Omit<Report, "id">;
  motif: "avant_modification" | "validation";
  savedAt: number;
  savedBy: string;
  savedByNom: string;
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
  rootName: "SPM Interventions",
  devisSansBon: "Devis sans bon",
  photosFolder: "Photos",
  suiviSheetName: "Suivi SPM",
} as const;

/** Noms des Cloud Functions callable (région europe-west1) */
export const FUNCTIONS = {
  inviteUser: "inviteUser", // (InviteRequest) => { uid }
  updateUser: "updateUser", // (UpdateUserRequest) => { ok: true }
  resendInvite: "resendInvite", // ({ uid }) => { ok: true }
  motDePasseTemporaire: "motDePasseTemporaire", // ({ uid }) => { motDePasse } (patron)
  motDePasseChoisi: "motDePasseChoisi", // () => { ok: true } (la personne a choisi le sien)
  majMonEmail: "majMonEmail", // () => { email } (recopie l'adresse vérifiée dans users/{uid})
} as const;

export const FUNCTIONS_REGION = "europe-west1";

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
  droitsSecretaire?: boolean;
  /** Patron affiché comme technicien */
  technicien?: boolean;
  /** Patron affiché comme secrétaire */
  afficheSecretaire?: boolean;
}

/* ------------------------------------------------------------------ */
/* ANNUAIRE (repris de l'« Annuaire SPM » existant)                     */
/* Collection Firestore : contacts/{id} -> Contact                      */
/* Storage : annuaire/{contactId}/{fileName}.pdf                        */
/* ------------------------------------------------------------------ */

export type ContactCategory =
  | "Locataires"
  | "Résidences"
  | "Gestionnaires"
  | "Fournisseurs"
  | "BPU";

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
  type: "BT" | "Devis" | "BPU" | "Autre";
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
  /** Qui a créé la fiche (un ouvrier ne modifie que les siennes) ; absent sur les fiches importées */
  createdBy?: string;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* NOTES DE FRAIS (tickets de caisse pour la comptabilité)             */
/* Collection Firestore : expenses/{id} -> Expense                      */
/* Storage : expenses/{uid}/{expenseId}/{n}.jpg|pdf                     */
/* Drive : SPM Interventions/Notes de frais/<Année>/<MM - Mois>/        */
/*   <yyyy-mm-dd>_<Ouvrier>_<Fournisseur>_<montant>€_<CARTE|A-REMBOURSER>.jpg */
/* + onglet "Frais" du Google Sheet "Suivi SPM"                         */
/* ------------------------------------------------------------------ */

/** Qui a payé : carte de la société, ou l'ouvrier a avancé les frais (à lui rembourser) */
export type PaymentMethod = "carte_societe" | "avance_ouvrier";

export type ExpenseCategory =
  | "materiel" // quincaillerie, fournitures chantier
  | "carburant"
  | "peage_parking"
  | "repas"
  | "outillage"
  | "autre";

export type ExpenseStatus =
  | "a_traiter" // envoyé, pas encore vu par la compta
  | "valide" // vu par la compta (carte société : terminé)
  | "rembourse" // avance ouvrier remboursée
  | "refuse";

export interface Expense {
  id: string;
  /** « bon_livraison » : bon de livraison sans prix ; absent = facture */
  nature?: "facture" | "bon_livraison";
  authorId: string; // ouvrier qui envoie le ticket
  authorName: string;
  date: string; // ISO yyyy-mm-dd (date du ticket)
  fournisseur: string; // ex: "Leroy Merlin", "Total"
  categorie: ExpenseCategory;
  montantTTC: number;
  montantTVA?: number;
  tauxTVA?: number;
  paymentMethod: PaymentMethod;
  /** Avance de l'ouvrier : somme qu'on lui doit (par défaut le montant TTC) */
  montantDu?: number;
  /** Bon de travaux concerné (optionnel) */
  workOrderId?: string | null;
  numeroBon?: string;
  notes?: string;
  photoPaths: string[]; // chemins Storage (photos du ticket / PDF de facture)
  status: ExpenseStatus;
  /** Remboursement (seulement si paymentMethod = 'avance_ouvrier') */
  rembourseLe?: string; // ISO yyyy-mm-dd
  rembourseParId?: string;
  /** Champs serveur (Drive) */
  driveFileId?: string;
  driveFileUrl?: string;
  driveFileIds?: string[]; // un id Drive par ticket, dans l'ordre de photoPaths
  createdAt: number;
  updatedAt: number;
}

/** Champs lus automatiquement sur la photo du ticket (OCR sur le téléphone, sans IA) */
export interface ExtractedReceipt {
  fournisseur?: string;
  date?: string; // ISO
  montantTTC?: number;
  montantTVA?: number;
  tauxTVA?: number;
  categorie?: ExpenseCategory;
  confidence?: number;
  warnings?: string[];
}

/** Événement de l'agenda sans bon (copie de app/src/types/models.ts). */
/** Photo jointe à un événement de l'agenda */
export interface EvenementPhoto {
  path: string;
  takenAt: number;
  /** uid de qui l'a ajoutée */
  by?: string;
}

export interface Evenement {
  id: string;
  titre: string;
  lieu?: string;
  notes?: string;
  /** Photos jointes (chemins Storage evenements/{id}/photos/…) */
  photos?: EvenementPhoto[];
  rdv: CalendarSlot;
  /** uids des personnes concernées (vide = tout le monde) */
  assignedTo: string[];
  createdBy: string;
  /** uid de la dernière personne qui a modifié l'événement (notifications) */
  updatedBy?: string;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* ABSENCES (congés, maladie)                                           */
/* Collection Firestore : absences/{id} -> Absence                      */
/* ------------------------------------------------------------------ */

export type AbsenceMotif = "conges" | "maladie";

/**
 * Absence d'une personne du jour `du` au jour `au` (inclus, yyyy-mm-dd). Ses rendez-vous de
 * la période passent au remplaçant, et on ne peut plus lui en donner pendant ce temps.
 */
export interface Absence {
  id: string;
  /** uid de la personne absente */
  uid: string;
  /**
   * Motif, notes et arrêt : rangés à part (absencesPrive/{id}), lus seulement par le bureau
   * et la personne elle-même. Absents pour les autres techniciens (« absent », sans motif).
   */
  motif?: AbsenceMotif;
  du: string;
  au: string;
  /** uid de la personne qui reprend ses rendez-vous (null = non assignés) */
  remplacant: string | null;
  notes?: string;
  /** Maladie : scan ou photo de l'arrêt de travail (lu par la personne et le bureau seulement) */
  justificatif?: AbsenceJustificatif | null;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

/** Fichier joint à une absence (Storage absences/{uid}/{absenceId}/…) */
export interface AbsenceJustificatif {
  path: string;
  nom: string;
  mimeType: string;
  ajouteLe: number;
}

/* ------------------------------------------------------------------ */
/* SAUVEGARDES (écran « Sauvegardes », fonction etatSauvegardes)        */
/* ------------------------------------------------------------------ */

/** vert = à jour ; orange = en retard ou pas encore en place ; rouge = en échec ; gris = illisible */
export type CouleurSauvegarde = "vert" | "orange" | "rouge" | "gris";

export type CleSauvegarde =
  | "base_nuit"
  | "base_minute"
  | "fichiers_corbeille"
  | "secours_base"
  | "secours_fichiers"
  | "bureau"
  | "essai";

export interface LigneSauvegarde {
  cle: CleSauvegarde;
  /** Ex. « Base de données, chaque nuit » */
  titre: string;
  /** Où est la copie : « Google, Belgique », « Google, Pays-Bas », « Ordinateur du bureau » */
  lieu: string;
  /** Dernière fois (ms), null si jamais ou inconnu */
  le: number | null;
  couleur: CouleurSauvegarde;
  /** Phrase courte : « Il y a 5 h », « Disque externe non branché », « Jamais fait » */
  detail: string;
}

export interface EtatSauvegardes {
  verifieLe: number;
  /** Le pire état des lignes */
  global: CouleurSauvegarde;
  lignes: LigneSauvegarde[];
}

/* ------------------------------------------------------------------ */
/* NOTIFICATIONS                                                        */
/* Thème de chaque notification push (functions/src/notifications)    */
/* ------------------------------------------------------------------ */

/** Thème d'une notification push (regroupement ; pas de réglage dans l'appli) */
export type ThemeNotification =
  | "rdv"
  | "agenda"
  | "documents"
  | "factures"
  | "commandes"
  | "heures"
  | "rappels"
  | "sauvegardes"
  | "signalements";

export const THEMES_NOTIFICATION: ThemeNotification[] = [
  "rdv",
  "agenda",
  "documents",
  "factures",
  "commandes",
  "heures",
  "rappels",
  "sauvegardes",
  "signalements",
];
