// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Formatage (français) et calculs d'affichage — logique pure, sans React Native.
 */
import { format } from "date-fns/format";
import { fr } from "date-fns/locale/fr";

import type {
  Adresse,
  CalendarSlot,
  LieuType,
  ReportLine,
  Role,
  WorkOrderStatus,
} from "./models";

import { type DateInput, toDate } from "./dates";

// ---------- Dates ----------

/** « lun. 12 déc. » */
export function formatDateFr(input: DateInput | null | undefined): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "EEE d MMM", { locale: fr });
}

/** « lundi 12 décembre 2026 » */
export function formatDateLongFr(input: DateInput | null | undefined): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "EEEE d MMMM yyyy", { locale: fr });
}

/** Première lettre en majuscule : « samedi 19 décembre » → « Samedi 19 décembre » */
export function majusculeInitiale(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** « Samedi 19 déc. » : date courte d'un titre étroit (Agenda) */
export function formatJourCourtFr(input: DateInput | null | undefined): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return "";
  return majusculeInitiale(format(d, "EEEE d MMM", { locale: fr }));
}

/** « 12/12/2026 » */
export function formatDateShortFr(input: DateInput | null | undefined): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "dd/MM/yyyy");
}

/** « 13/12/26 » : date courte pour une ligne de liste serrée */
export function formatDateCourteFr(
  input: DateInput | null | undefined,
): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "dd/MM/yy");
}

/** « 09:00 » */
export function formatTime(input: DateInput | null | undefined): string {
  if (input == null || input === "") return "";
  const d = toDate(input);
  return Number.isNaN(d.getTime()) ? "" : format(d, "HH:mm");
}

/** « lun. 12 déc. · 09:00–10:30 » (date de fin ajoutée si le créneau dépasse le jour). */
export function formatSlot(slot: CalendarSlot | null | undefined): string {
  if (!slot) return "";
  const start = toDate(slot.start);
  if (Number.isNaN(start.getTime())) return "";
  let end = toDate(slot.end);
  if (Number.isNaN(end.getTime())) end = start;
  const sameDay = format(start, "yyyy-MM-dd") === format(end, "yyyy-MM-dd");
  return sameDay
    ? `${formatDateFr(start)} · ${formatTime(start)}–${formatTime(end)}`
    : `${formatDateFr(start)} ${formatTime(start)} – ${formatDateFr(end)} ${formatTime(end)}`;
}

// ---------- Téléphone, adresse ----------

/** Chiffres (et « + » initial) d'un numéro. */
function cleanPhone(phone: string): string {
  const trimmed = String(phone).trim();
  const plus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");
  if (!plus && digits.startsWith("0033")) return `+${digits.slice(2)}`;
  if (plus && digits.startsWith("330") && digits.length === 12)
    digits = `33${digits.slice(3)}`; // +33 (0)6...
  return plus ? `+${digits}` : digits;
}

/** « 06 12 34 56 78 » ; « +33 6 12 34 56 78 » ; autres formats rendus tels quels. */
export function formatPhoneFr(phone: string | null | undefined): string {
  if (!phone) return "";
  const p = cleanPhone(phone);
  if (/^0\d{9}$/.test(p)) return p.replace(/(\d{2})(?=\d)/g, "$1 ");
  if (/^\+33\d{9}$/.test(p)) {
    const national = p.slice(3);
    return `+33 ${national[0]} ${national.slice(1).replace(/(\d{2})(?=\d)/g, "$1 ")}`;
  }
  return String(phone).trim();
}

/** Lien « tel: » ; chaîne vide si pas de numéro. */
export function telLink(phone: string | null | undefined): string {
  if (!phone) return "";
  const p = cleanPhone(phone);
  return p.replace("+", "") ? `tel:${p}` : "";
}

/** Lien SMS (message) vers le numéro. */
export function smsLink(phone: string | null | undefined): string {
  const t = telLink(phone);
  return t ? `sms:${t.slice(4)}` : "";
}

/** « 12 avenue des Fleurs, 06000 Nice » */
export function formatAdresse(
  adresse: Partial<Adresse> | null | undefined,
): string {
  if (!adresse) return "";
  // Code postal rangé en nombre (Excel) : converti, pas de plantage sur .trim()
  const t = (s: unknown) => (s == null ? "" : String(s).trim());
  const cpVille = [t(adresse.codePostal), t(adresse.ville)]
    .filter(Boolean)
    .join(" ");
  return [t(adresse.rue), cpVille].filter(Boolean).join(", ");
}

/**
 * Lien d'itinéraire vers l'adresse.
 * Passer `Platform.OS` : Apple Plans sur iOS, `geo:` sur Android, Google Maps ailleurs.
 */
export function mapsLink(
  adresse: Partial<Adresse> | string,
  os: string = "web",
): string {
  const text = typeof adresse === "string" ? adresse : formatAdresse(adresse);
  const q = encodeURIComponent(text);
  if (os === "ios") return `https://maps.apple.com/?q=${q}`;
  if (os === "android") return `geo:0,0?q=${q}`;
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

// ---------- Libellés ----------

export const STATUS_LABELS: Record<WorkOrderStatus, string> = {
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

const STATUS_COLORS: Record<WorkOrderStatus, string> = {
  a_planifier: "#E5484D", // rouge
  planifie: "#0090FF", // bleu
  en_cours: "#F76B15", // orange
  termine: "#30A46C", // vert
  devis_a_faire: "#8E4EC6", // violet
  a_regulariser: "#D6409F", // rose
  facture: "#60646C", // gris
  paye: "#30A46C", // vert
  annule: "#B0B4BA", // gris clair
};

export function statusLabel(status: WorkOrderStatus): string {
  return STATUS_LABELS[status] ?? (status ? String(status) : "");
}

export function statusColor(status: WorkOrderStatus): string {
  return STATUS_COLORS[status] ?? "#60646C";
}

const LIEU_TYPE_LABELS: Record<LieuType, string> = {
  logement_occupe: "Logement occupé",
  logement_vide: "Logement vide",
  parties_communes: "Parties communes",
};

export function lieuTypeLabel(lieuType: LieuType): string {
  return LIEU_TYPE_LABELS[lieuType] ?? (lieuType ? String(lieuType) : "");
}

const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrateur",
  ouvrier: "Technicien",
  secretaire: "Secrétaire",
};

export function roleLabel(role: Role): string {
  return ROLE_LABELS[role] ?? (role ? String(role) : "");
}

/**
 * Libellé affiché d'un compte : les droits admin de Ludwig (« Technicien ») et de Samantha
 * (« Secrétaire ») restent cachés.
 */
export function libelleCompte(u: {
  role: Role;
  droitsSecretaire?: boolean;
  technicien?: boolean;
  afficheSecretaire?: boolean;
}): string {
  if (u.droitsSecretaire) return "Technicien · droits de secrétaire";
  if (u.role === "ouvrier" || u.technicien) return "Technicien";
  if (u.role === "secretaire" || u.afficheSecretaire) return "Secrétaire";
  return "Patron";
}

// ---------- Montants ----------

/** Arrondi au centime (gère les erreurs de virgule flottante, ex. 1.005 -> 1.01). */
export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return (
    Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100 || 0
  );
}

/** « 1 234,50 € » (espaces insécables, indépendant du moteur Intl). */
export function formatEuro(value: number | null | undefined): string {
  const v = roundCents(value ?? 0);
  const negative = v < 0;
  const [int, dec] = Math.abs(v).toFixed(2).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${negative ? "-" : ""}${grouped},${dec} €`;
}

interface Totals {
  totalHT: number;
  totalTVA: number;
  totalTTC: number;
}

/** Montant HT d'une ligne, arrondi au centime. */
export function lineTotalHT(
  line: Pick<ReportLine, "quantite" | "prixUnitaireHT">,
): number {
  return roundCents(
    (Number(line.quantite) || 0) * (Number(line.prixUnitaireHT) || 0),
  );
}

/** Totaux HT / TVA / TTC arrondis au centime (TVA calculée sur le total HT). */
export function computeTotals(
  lignes: Pick<ReportLine, "quantite" | "prixUnitaireHT">[],
  tauxTVA: number,
): Totals {
  const totalHT = roundCents(
    lignes.reduce((sum, l) => sum + lineTotalHT(l), 0),
  );
  const totalTVA = roundCents((totalHT * (Number(tauxTVA) || 0)) / 100);
  return { totalHT, totalTVA, totalTTC: roundCents(totalHT + totalTVA) };
}
