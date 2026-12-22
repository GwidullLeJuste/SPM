/**
 * Fonctions pures de nommage / formatage pour la synchronisation Google Drive
 * et la Google Sheet "Suivi SPM". Aucune dépendance réseau : testées unitairement.
 */
import { createHash } from "crypto";
import { DRIVE_LAYOUT } from "../partage/models";
import type {
  Report,
  ReportType,
  WorkOrder,
  WorkOrderStatus,
} from "../partage/models";

export const FOLDER_MIME = "application/vnd.google-apps.folder";
const MAX_NAME_LENGTH = 100;
const TIME_ZONE = "Europe/Paris";

/**
 * Champs serveur écrits par la synchronisation Drive. Ils sont ignorés lors de la
 * détection des changements pour éviter les boucles infinies de déclenchement.
 */
export const WORK_ORDER_SERVER_FIELDS = [
  "driveFolderId",
  "driveFolderUrl",
  "driveSourceFileId",
  "driveSourceFilePath",
  "updatedAt",
] as const;

export const REPORT_SERVER_FIELDS = [
  "driveFileId",
  "driveFileUrl",
  "drivePdfMd5",
  "updatedAt",
] as const;

/** Champs serveur ajoutés au contrat WorkOrder par la synchro Drive. */
export interface WorkOrderDriveFields {
  driveFolderId?: string;
  driveFolderUrl?: string;
  /** ID Drive de la copie du fichier d'origine (BT_<N°Bon>.<ext>) */
  driveSourceFileId?: string;
  /** sourceFilePath copié en dernier (pour détecter un remplacement du fichier) */
  driveSourceFilePath?: string;
}

/** Champs serveur ajoutés au contrat Report par la synchro Drive. */
export interface ReportDriveFields {
  driveFileId?: string;
  driveFileUrl?: string;
  /** Empreinte MD5 (Storage) du PDF copié en dernier, pour détecter une régénération */
  drivePdfMd5?: string;
}

/**
 * Nettoie un nom de fichier / dossier Drive : supprime / et \, les caractères de
 * contrôle, compacte les espaces, coupe à 100 caractères.
 */
export function sanitizeName(raw: unknown, fallback = "Sans nom"): string {
  const s = String(raw ?? "")
    .replace(/[/\\]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cut = s.slice(0, MAX_NAME_LENGTH).trim();
  return cut || fallback;
}

/** Échappe une valeur pour l'insérer entre apostrophes dans une requête Drive (q=). */
export function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/** Date du jour au format yyyy-mm-dd (fuseau Europe/Paris). */
export function todayIso(now: Date = new Date()): string {
  // en-CA formate en yyyy-mm-dd
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Renvoie une date ISO yyyy-mm-dd valide, sinon la date du jour. */
function isoDateOrToday(value: unknown, now: Date = new Date()): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    return value.slice(0, 10);
  return todayIso(now);
}

/** Année (yyyy) d'une date ISO ; année courante si absente / invalide. */
export function yearOf(isoDate: unknown, now: Date = new Date()): string {
  return isoDateOrToday(isoDate, now).slice(0, 4);
}

type FolderSource = Pick<
  Partial<WorkOrder>,
  "bailleur" | "numeroBon" | "residence" | "dateEmission"
> & {
  adresse?: { ville?: string } | null;
};

/** `<N°Bon> - <Résidence> - <Ville>` (parties vides omises). */
export function workOrderFolderName(wo: FolderSource): string {
  const parts = [wo.numeroBon, wo.residence, wo.adresse?.ville]
    .map((p) => String(p ?? "").trim())
    .filter((p) => p.length > 0);
  return sanitizeName(parts.join(" - "), "Bon sans numéro");
}

/** Chemin relatif à la racine : [Bailleur, Année, "<N°Bon> - <Résidence> - <Ville>"]. */
export function workOrderFolderPath(
  wo: FolderSource,
  now: Date = new Date(),
): string[] {
  return [
    sanitizeName(wo.bailleur, "Bailleur inconnu"),
    yearOf(wo.dateEmission, now),
    workOrderFolderName(wo),
  ];
}

/** Chemin du dossier d'un devis sans bon : ["Devis sans bon", Année]. */
export function devisSansBonFolderPath(
  dateIntervention: unknown,
  now: Date = new Date(),
): string[] {
  return [DRIVE_LAYOUT.devisSansBon, yearOf(dateIntervention, now)];
}

/** Extension (minuscule, sans point) déduite du chemin puis du type MIME ; 'pdf' par défaut. */
export function fileExtension(
  path: string,
  contentType?: string | null,
): string {
  const base = path.split("/").pop() ?? "";
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(base);
  if (m) return m[1].toLowerCase();
  const byMime: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/webp": "webp",
  };
  return (contentType && byMime[contentType.toLowerCase()]) || "pdf";
}

/** `BT_<N°Bon>.<ext>` */
export function sourceFileName(
  numeroBon: unknown,
  path: string,
  contentType?: string | null,
): string {
  return sanitizeName(
    `BT_${sanitizeName(numeroBon, "sans-numero")}.${fileExtension(path, contentType)}`,
  );
}

function reportTypeLabel(type: ReportType | string | undefined): string {
  return type === "devis" ? "Devis" : "Attestation";
}

type ReportNameSource = Pick<
  Partial<Report>,
  "type" | "workOrderId" | "numeroBon" | "residence" | "dateIntervention"
>;

/** Le rapport est-il un devis sans bon (rangé dans "Devis sans bon/<Année>/") ? */
export function isSansBon(report: ReportNameSource): boolean {
  return !report.workOrderId;
}

/**
 * `Attestation_<N°Bon>_<date>.pdf`, `Devis_<N°Bon>_<date>.pdf`,
 * ou pour un devis sans bon `Devis_<Résidence>_<date>.pdf`.
 */
export function reportPdfName(
  report: ReportNameSource,
  now: Date = new Date(),
): string {
  const label = reportTypeLabel(report.type);
  const date = isoDateOrToday(report.dateIntervention, now);
  const id = isSansBon(report)
    ? sanitizeName(report.residence || report.numeroBon, "sans-residence")
    : sanitizeName(report.numeroBon, "sans-numero");
  return sanitizeName(`${label}_${id}_${date}.pdf`);
}

/**
 * `<Type>_<date>_<doc>_<photo>.jpg` : `<doc>` = début de l'id du document, `<photo>` =
 * empreinte courte du chemin Storage de la photo. Le nom est unique (deux documents du
 * même type le même jour, photo retirée puis ajoutée) et stable d'une synchro à l'autre :
 * une photo déjà copiée est reconnue à son nom, une nouvelle n'est jamais sautée.
 * Pour un devis sans bon, le dossier Photos est partagé par tous les devis de l'année :
 * on insère la résidence (`Devis_<Résidence>_<date>_<doc>_<photo>.jpg`).
 */
export function photoFileName(
  report: ReportNameSource,
  reportId: string,
  photoPath: string,
  now: Date = new Date(),
): string {
  const date = isoDateOrToday(report.dateIntervention, now);
  const label = reportTypeLabel(report.type);
  const prefix = isSansBon(report)
    ? `${label}_${sanitizeName(report.residence, "sans-residence")}`
    : label;
  const doc = sanitizeName(reportId.slice(0, 6), "doc");
  const photo = createHash("sha1").update(photoPath).digest("hex").slice(0, 8);
  return sanitizeName(`${prefix}_${date}_${doc}_${photo}.jpg`);
}

export function driveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

export function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}

// ---------------------------------------------------------------------------
// Détection des changements
// ---------------------------------------------------------------------------

function stableStringify(v: unknown): string {
  if (v === undefined) return "undefined";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  // Timestamp Firestore & co : toJSON / toMillis
  const anyV = v as { toMillis?: () => number };
  if (typeof anyV.toMillis === "function") return `ts:${anyV.toMillis()}`;
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  const keys = Object.keys(v as object).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`).join(",")}}`;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b);
}

/** Liste des champs (1er niveau) modifiés, en ignorant `ignored`. */
export function changedFields(
  before: Record<string, unknown> | undefined | null,
  after: Record<string, unknown> | undefined | null,
  ignored: readonly string[] = [],
): string[] {
  const b = before ?? {};
  const a = after ?? {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const out: string[] = [];
  for (const k of keys) {
    if (ignored.includes(k)) continue;
    if (!deepEqual(b[k], a[k])) out.push(k);
  }
  return out.sort();
}

/** Les champs qui déterminent l'emplacement du dossier Drive d'un bon ont-ils changé ? */
export function folderKeyChanged(
  before: FolderSource | undefined | null,
  after: FolderSource,
): boolean {
  if (!before) return true;
  return (
    workOrderFolderPath(before, new Date(0)).join("/") !==
    workOrderFolderPath(after, new Date(0)).join("/")
  );
}

// ---------------------------------------------------------------------------
// Google Sheet "Suivi SPM"
// ---------------------------------------------------------------------------

export const SHEET_HEADERS = [
  "N° bon",
  "Bailleur",
  "Résidence",
  "Adresse",
  "Ville",
  "Locataire",
  "Téléphone",
  "Objet",
  "Date émission",
  "Échéance",
  "Statut",
  "Ouvriers",
  "RDV",
  "Lien dossier Drive",
  "Attestation",
  "Devis",
  "ID",
] as const;

/** Index (0-based) des colonnes utiles. */
export const COL = {
  numeroBon: 0,
  statut: 10,
  lienDossier: 13,
  attestation: 14,
  devis: 15,
  /** Id du bon (colonne masquée) : clé de la ligne, jamais le n° saisi (F21) */
  id: 16,
} as const;

/** Lettre de colonne A1 pour un index 0-based (0 -> A, 15 -> P, 26 -> AA). */
export function columnLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const STATUS_LABELS: Record<WorkOrderStatus, string> = {
  a_planifier: "À planifier",
  planifie: "Planifié",
  en_cours: "En cours",
  termine: "Terminé",
  devis_a_faire: "Devis à faire",
  a_regulariser: "À régulariser",
  facture: "Facturé",
  paye: "Payé",
  annule: "Annulé",
};

export const DELETED_LABEL = "Supprimé";

export function statusLabel(status: unknown): string {
  const s = String(status);
  return Object.hasOwn(STATUS_LABELS, s)
    ? STATUS_LABELS[s as WorkOrderStatus]
    : textCell(status);
}

/**
 * Cellule texte pour valueInputOption USER_ENTERED : le préfixe apostrophe force le
 * texte (garde les zéros de tête des n° de bon / téléphones et neutralise toute
 * formule injectée via un PDF extrait). L'apostrophe n'est pas affichée.
 */
function textCell(value: unknown): string {
  const s = String(value ?? "").trim();
  return s ? `'${s}` : "";
}

/** Date ISO laissée telle quelle : Sheets la reconnaît comme date. */
function dateCell(value: unknown): string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : "";
}

/** "dd/mm/yyyy HH:MM–HH:MM" (Europe/Paris), ou "" si pas de RDV. */
export function formatRdv(
  rdv: { start: number; end: number } | null | undefined,
): string {
  // Une date impossible (NaN, au-delà de l'an 275760) ferait planter la mise en forme
  const lisible = (v: unknown) => typeof v === "number" && !Number.isNaN(new Date(v).getTime());
  if (!rdv || !lisible(rdv.start)) return "";
  const date = new Intl.DateTimeFormat("fr-FR", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(rdv.start));
  const time = (ms: number) =>
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  return lisible(rdv.end)
    ? `${date} ${time(rdv.start)}–${time(rdv.end)}`
    : `${date} ${time(rdv.start)}`;
}

/**
 * Colonnes A..N d'une ligne de suivi (Attestation / Devis sont gérées par le
 * trigger des rapports et ne sont pas écrasées).
 */
export function buildSheetRow(
  wo: Partial<WorkOrder>,
  ouvriers: string[],
  folderUrl: string | undefined,
): string[] {
  const adresse = wo.adresse;
  const rue = [adresse?.rue, adresse?.codePostal]
    .filter((p) => p && String(p).trim())
    .join(" ");
  return [
    textCell(wo.numeroBon),
    textCell(wo.bailleur),
    textCell(wo.residence),
    textCell(rue),
    textCell(adresse?.ville),
    textCell(wo.locataire?.nom),
    textCell(wo.locataire?.telephone),
    textCell(wo.objet),
    dateCell(wo.dateEmission),
    dateCell(wo.dateEcheance),
    statusLabel(wo.status),
    textCell(ouvriers.join(", ")),
    formatRdv(wo.rdv),
    folderUrl ?? "",
  ];
}

/** Trouve l'index (0-based, ligne d'en-tête comprise) de la clé dans la colonne lue. */
export function findRowIndex(
  columnA: unknown[][] | null | undefined,
  key: string,
): number {
  if (!key || !columnA) return -1;
  // comparaison exacte : un id « X » avec une espace n'est pas la ligne « X » (F21)
  for (let i = 1; i < columnA.length; i++) {
    const cell = columnA[i]?.[0];
    if (cell !== undefined && String(cell) === key) return i;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Erreurs transitoires
// ---------------------------------------------------------------------------

const TRANSIENT_HTTP = new Set([408, 429, 500, 502, 503, 504]);
const TRANSIENT_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "EPIPE",
  "ESOCKETTIMEDOUT",
]);
// gRPC (Firestore) : DEADLINE_EXCEEDED, RESOURCE_EXHAUSTED, ABORTED, INTERNAL, UNAVAILABLE
const TRANSIENT_GRPC = new Set([4, 8, 10, 13, 14]);
const TRANSIENT_REASONS = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "backendError",
  "internalError",
]);

/** Une erreur justifie-t-elle un nouvel essai (relance de la fonction) ? */
export function isTransientError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as {
    code?: unknown;
    status?: unknown;
    response?: {
      status?: unknown;
      data?: { error?: { errors?: { reason?: string }[] } };
    };
    errors?: { reason?: string }[];
    message?: unknown;
  };
  const httpStatus = Number(
    e.response?.status ??
      e.status ??
      (typeof e.code === "number" && e.code >= 100 ? e.code : NaN),
  );
  if (TRANSIENT_HTTP.has(httpStatus)) return true;
  const reasons = [
    ...(e.errors ?? []),
    ...(e.response?.data?.error?.errors ?? []),
  ].map((x) => x?.reason);
  if (httpStatus === 403 && reasons.some((r) => r && TRANSIENT_REASONS.has(r)))
    return true;
  if (typeof e.code === "string" && TRANSIENT_CODES.has(e.code)) return true;
  if (typeof e.code === "number" && e.code < 100 && TRANSIENT_GRPC.has(e.code))
    return true;
  if (
    typeof e.message === "string" &&
    /socket hang up|network timeout/i.test(e.message)
  )
    return true;
  return false;
}

// ---------------------------------------------------------------------------
// Notes de frais
// ---------------------------------------------------------------------------

const EXPENSE_ROOT = "Notes de frais";
export const EXPENSE_TAB = "Frais";

export const EXPENSE_SERVER_FIELDS = [
  "driveFileId",
  "driveFileUrl",
  "driveFileIds",
  "updatedAt",
] as const;

/** Champs qui changent l'emplacement / le nom des fichiers Drive d'une note de frais. */
export const EXPENSE_DRIVE_FIELDS = [
  "photoPaths",
  "date",
  "montantTTC",
  "fournisseur",
  "paymentMethod",
  "authorName",
  "nature",
] as const;

/** Champs serveur ajoutés au contrat Expense par la synchro Drive. */
export interface ExpenseDriveFields {
  driveFileId?: string;
  driveFileUrl?: string;
  /** IDs Drive des copies, dans l'ordre de photoPaths (mise à jour sans doublon) */
  driveFileIds?: string[];
}

const MOIS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
] as const;

/** ["Notes de frais", "2026", "03 - Mars"] d'après la date du ticket. */
export function expenseFolderPath(
  date: unknown,
  now: Date = new Date(),
): string[] {
  const iso = isoDateOrToday(date, now);
  const month = Math.min(12, Math.max(1, Number(iso.slice(5, 7)) || 1));
  return [
    EXPENSE_ROOT,
    iso.slice(0, 4),
    `${String(month).padStart(2, "0")} - ${MOIS_FR[month - 1]}`,
  ];
}

/** 12.5 -> "12,50" */
export function formatMontant(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n.toFixed(2).replace(".", ",") : "0,00";
}

function paymentTag(method: unknown): string {
  return method === "avance_ouvrier" ? "A-REMBOURSER" : "CARTE";
}

interface ExpenseNameSource {
  /** « bon_livraison » : bon de livraison sans prix ; absent = facture */
  nature?: string;
  date?: string;
  authorName?: string;
  fournisseur?: string;
  montantTTC?: number;
  paymentMethod?: string;
}

/** Bon de livraison (matériel reçu ou récupéré, sans prix) */
export function estBonLivraison(e: { nature?: unknown }): boolean {
  return e.nature === "bon_livraison";
}

/**
 * `<yyyy-mm-dd>_<Ouvrier>_<Fournisseur>_<montant>€_<CARTE|A-REMBOURSER>[_<n>].<ext>`
 * (`_<n>` seulement s'il y a plusieurs fichiers ; n commence à 1).
 * Bon de livraison : `<yyyy-mm-dd>_<Ouvrier>_<Fournisseur>_BON-LIVRAISON[_<n>].<ext>`.
 */
export function expenseFileName(
  e: ExpenseNameSource,
  path: string,
  index: number,
  total: number,
  contentType?: string | null,
  now: Date = new Date(),
): string {
  const part = (v: unknown, fb: string) =>
    sanitizeName(v, fb).slice(0, 30).trim();
  const ext = fileExtension(path, contentType || "image/jpeg");
  const base = [
    isoDateOrToday(e.date, now),
    part(e.authorName, "Ouvrier"),
    part(e.fournisseur, "Fournisseur"),
    ...(estBonLivraison(e)
      ? ["BON-LIVRAISON"]
      : [`${formatMontant(e.montantTTC)}€`, paymentTag(e.paymentMethod)]),
  ].join("_");
  const suffix = total > 1 ? `_${index + 1}` : "";
  return sanitizeName(`${base}${suffix}.${ext}`);
}

export const EXPENSE_SHEET_HEADERS = [
  "Date",
  "Ouvrier",
  "Fournisseur",
  "Catégorie",
  "Montant TTC",
  "TVA",
  "Payé par",
  "À rembourser",
  "Statut",
  "Remboursé le",
  "N° bon",
  "Notes",
  "Lien Drive",
  "ID",
] as const;

export const EXPENSE_COL = { statut: 8, id: 13 } as const;

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  materiel: "Matériel",
  carburant: "Carburant",
  peage_parking: "Péage / parking",
  repas: "Repas",
  outillage: "Outillage",
  autre: "Autre",
};

const EXPENSE_STATUS_LABELS: Record<string, string> = {
  a_traiter: "À traiter",
  valide: "Validé",
  rembourse: "Remboursé",
  refuse: "Refusé",
};

const PAYMENT_LABELS: Record<string, string> = {
  carte_societe: "Carte société",
  avance_ouvrier: "Avancé par l'ouvrier",
};

function num(v: unknown): number | "" {
  return typeof v === "number" && Number.isFinite(v) ? v : "";
}

/** Montant restant à rembourser à l'ouvrier. */
export function montantARembourser(e: {
  nature?: string;
  paymentMethod?: string;
  status?: string;
  montantTTC?: number;
}): number {
  if (
    estBonLivraison(e) ||
    e.paymentMethod !== "avance_ouvrier" ||
    e.status === "rembourse" ||
    e.status === "refuse"
  )
    return 0;
  return typeof e.montantTTC === "number" && Number.isFinite(e.montantTTC)
    ? e.montantTTC
    : 0;
}

/**
 * Ligne de l'onglet "Frais". Les montants sont des nombres (pas des chaînes)
 * pour rester des nombres quel que soit le format régional du classeur.
 */
export function buildExpenseRow(
  id: string,
  e: ExpenseNameSource & {
    categorie?: string;
    montantTVA?: number;
    status?: string;
    rembourseLe?: string;
    numeroBon?: string;
    notes?: string;
  },
  driveUrl: string | undefined,
): (string | number)[] {
  // Bon de livraison : pas de montant ni de paiement (cases vides)
  if (estBonLivraison(e))
    return [
      dateCell(e.date),
      textCell(e.authorName),
      textCell(e.fournisseur),
      "Bon de livraison",
      "",
      "",
      "",
      "",
      EXPENSE_STATUS_LABELS[String(e.status)] ?? textCell(e.status),
      "",
      textCell(e.numeroBon),
      textCell(e.notes),
      driveUrl ?? "",
      textCell(id),
    ];
  return [
    dateCell(e.date),
    textCell(e.authorName),
    textCell(e.fournisseur),
    EXPENSE_CATEGORY_LABELS[String(e.categorie)] ?? textCell(e.categorie),
    num(e.montantTTC),
    num(e.montantTVA),
    PAYMENT_LABELS[String(e.paymentMethod)] ?? textCell(e.paymentMethod),
    montantARembourser(e),
    EXPENSE_STATUS_LABELS[String(e.status)] ?? textCell(e.status),
    dateCell(e.rembourseLe),
    textCell(e.numeroBon),
    textCell(e.notes),
    driveUrl ?? "",
    textCell(id),
  ];
}
