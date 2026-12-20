/**
 * Flux iCalendar (.ics) du planning d'une personne, pour l'abonnement depuis
 * Apple Calendrier, Google Agenda, Outlook… Logique pure, testée.
 */
import type { Evenement, WorkOrder } from "../partage/models";

/** Événement de l'agenda sans bon (réunion, dépôt, garage…) */
type EvenementIcs = Pick<
  Evenement,
  "id" | "titre" | "lieu" | "notes" | "photos" | "rdv" | "updatedAt"
>;

type Bon = Pick<
  WorkOrder,
  | "id"
  | "numeroBon"
  | "bailleur"
  | "residence"
  | "adresse"
  | "lieuType"
  | "locataire"
  | "objet"
  | "status"
  | "rdv"
  | "updatedAt"
> & {
  urgence?: boolean;
  notes?: string;
  contactSurPlace?: WorkOrder["contactSurPlace"];
};

/** Échappement des textes iCalendar (RFC 5545 §3.3.11). */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    // Autres caractères de contrôle interdits (RFC 5545) : certains lecteurs y couperaient la ligne
    .replace(/[\x00-\x08\x0B-\x1F\x7F\u0085\u2028\u2029]/g, " ");
}

/** Texte venu de la base : tout autre type (nombre, objet…) compte pour vide. */
const t = (x: unknown): string => (typeof x === "string" ? x.trim() : "");

/** Id sûr pour UID : les id Firestore automatiques passent tels quels, le reste est remplacé. */
const uid = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, "_");

const date = (x: unknown): x is number =>
  typeof x === "number" && x >= 0 && x <= 4102444800000; // 1970 → 2100, comme les règles

/** Rendez-vous lisible : dates valides, fin après le début. */
const rdvOk = (r: unknown): r is { start: number; end: number } => {
  const v = r as { start?: unknown; end?: unknown } | null;
  return !!v && date(v.start) && date(v.end) && v.end >= v.start;
};

/** Coupe les lignes à 75 octets (suite précédée d'un espace). */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/** 20261212T083000Z */
export function icsDate(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function ref(wo: Bon): string {
  if (wo.urgence) return "URGENCE";
  const n = t(wo.numeroBon);
  return /^[A-Za-z]/.test(n) ? n : `BT ${n}`;
}

function who(wo: Bon): string {
  if (t(wo.locataire?.nom)) return t(wo.locataire?.nom);
  if (wo.lieuType === "logement_vide") return "Logement vide";
  if (wo.lieuType === "parties_communes") return "Parties communes";
  return "";
}

/** Titre court : « Mme Martin · Les Oliviers · BT 2026 1234 » */
export function eventSummary(wo: Bon): string {
  return [
    wo.urgence ? "URGENCE" : "",
    who(wo),
    t(wo.residence),
    wo.urgence ? "" : ref(wo),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function eventDescription(wo: Bon): string {
  const tel = t(wo.locataire?.telephone);
  const c = wo.contactSurPlace;
  return [
    t(wo.objet),
    `${t(wo.bailleur)} · ${ref(wo)}`,
    tel ? `Tél. ${who(wo)} : ${tel}` : "",
    c && typeof c === "object"
      ? `${t(c.role)} : ${[t(c.nom), t(c.telephone), t(c.mail)].filter(Boolean).join(" · ")}`
      : "",
    t(wo.notes) ? `Note : ${t(wo.notes)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function eventLocation(wo: Bon): string {
  const a = wo.adresse;
  return [t(a?.rue), [t(a?.codePostal), t(a?.ville)].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
}

export function buildIcs(
  bons: Bon[],
  opts: { calendarName: string; now?: number; host?: string },
  evenements: EvenementIcs[] = [],
): string {
  const now = opts.now ?? Date.now();
  const host = opts.host ?? "spm-bons";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SPM//Bons de travaux//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.calendarName)}`,
    "X-WR-TIMEZONE:Europe/Paris",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  const modifie = (x: unknown) => icsDate(date(x) && x ? x : now);
  // Un rendez-vous illisible est sauté : il ne doit jamais casser l'agenda de toute l'équipe.
  const list = bons
    .filter((w) => rdvOk(w.rdv) && w.status !== "annule")
    .sort((a, b) => a.rdv!.start - b.rdv!.start);
  for (const wo of list) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid(wo.id)}@${host}`,
      `DTSTAMP:${icsDate(now)}`,
      `LAST-MODIFIED:${modifie(wo.updatedAt)}`,
      `DTSTART:${icsDate(wo.rdv!.start)}`,
      `DTEND:${icsDate(wo.rdv!.end)}`,
      `SUMMARY:${escapeText(eventSummary(wo))}`,
      `DESCRIPTION:${escapeText(eventDescription(wo))}`,
    );
    const loc = eventLocation(wo);
    if (loc) lines.push(`LOCATION:${escapeText(loc)}`);
    if (["termine", "a_regulariser", "facture", "paye"].includes(wo.status))
      lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }
  const evs = evenements.filter((e) => rdvOk(e.rdv)).sort((a, b) => a.rdv.start - b.rdv.start);
  for (const ev of evs) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:ev-${uid(ev.id)}@${host}`,
      `DTSTAMP:${icsDate(now)}`,
      `LAST-MODIFIED:${modifie(ev.updatedAt)}`,
      `DTSTART:${icsDate(ev.rdv.start)}`,
      `DTEND:${icsDate(ev.rdv.end)}`,
      `SUMMARY:${escapeText(t(ev.titre) || "Événement")}`,
    );
    const nbPhotos = Array.isArray(ev.photos) ? ev.photos.length : 0;
    const desc = [
      t(ev.notes),
      nbPhotos
        ? `${nbPhotos} photo${nbPhotos > 1 ? "s" : ""} dans l'application SPM`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`);
    if (t(ev.lieu)) lines.push(`LOCATION:${escapeText(t(ev.lieu))}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
