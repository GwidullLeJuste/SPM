/**
 * Flux iCalendar (.ics) du planning d'une personne, pour l'abonnement depuis
 * Apple Calendrier, Google Agenda, Outlook… Logique pure, testée.
 */
import type { Evenement, WorkOrder } from "../shared/models";

/** Événement de l'agenda sans bon (réunion, dépôt, garage…) */
export type EvenementIcs = Pick<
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
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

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
  const n = wo.numeroBon.trim();
  return /^[A-Za-z]/.test(n) ? n : `BT ${n}`;
}

function who(wo: Bon): string {
  if (wo.locataire?.nom?.trim()) return wo.locataire.nom.trim();
  if (wo.lieuType === "logement_vide") return "Logement vide";
  if (wo.lieuType === "parties_communes") return "Parties communes";
  return "";
}

/** Titre court : « Mme Martin · Les Oliviers · BT 2026 1234 » */
export function eventSummary(wo: Bon): string {
  return [
    wo.urgence ? "URGENCE" : "",
    who(wo),
    wo.residence?.trim(),
    wo.urgence ? "" : ref(wo),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function eventDescription(wo: Bon): string {
  const tel = wo.locataire?.telephone?.trim();
  return [
    wo.objet?.trim(),
    `${wo.bailleur} · ${ref(wo)}`,
    tel ? `Tél. ${who(wo)} : ${tel}` : "",
    wo.contactSurPlace
      ? `${wo.contactSurPlace.role} : ${[wo.contactSurPlace.nom, wo.contactSurPlace.telephone, wo.contactSurPlace.mail].filter(Boolean).join(" · ")}`
      : "",
    wo.notes?.trim() ? `Note : ${wo.notes.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function eventLocation(wo: Bon): string {
  const a = wo.adresse;
  return [a?.rue, [a?.codePostal, a?.ville].filter(Boolean).join(" ")]
    .filter((s) => s && s.trim())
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
  const list = bons
    .filter((w) => w.rdv && w.status !== "annule")
    .sort((a, b) => a.rdv!.start - b.rdv!.start);
  for (const wo of list) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${wo.id}@${host}`,
      `DTSTAMP:${icsDate(now)}`,
      `LAST-MODIFIED:${icsDate(wo.updatedAt || now)}`,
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
  for (const ev of [...evenements].sort((a, b) => a.rdv.start - b.rdv.start)) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:ev-${ev.id}@${host}`,
      `DTSTAMP:${icsDate(now)}`,
      `LAST-MODIFIED:${icsDate(ev.updatedAt || now)}`,
      `DTSTART:${icsDate(ev.rdv.start)}`,
      `DTEND:${icsDate(ev.rdv.end)}`,
      `SUMMARY:${escapeText(ev.titre.trim() || "Événement")}`,
    );
    const nbPhotos = ev.photos?.length ?? 0;
    const desc = [
      ev.notes?.trim(),
      nbPhotos
        ? `${nbPhotos} photo${nbPhotos > 1 ? "s" : ""} dans l'application SPM`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`);
    if (ev.lieu?.trim()) lines.push(`LOCATION:${escapeText(ev.lieu.trim())}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
