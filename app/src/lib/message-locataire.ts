/**
 * Message de rendez-vous préparé pour le locataire (ou le gardien en parties communes),
 * envoyé par SMS depuis le téléphone : le technicien le relit et l'envoie lui-même.
 */
import { format } from "date-fns/format";
import { isSameDay } from "date-fns/isSameDay";
import { addDays } from "date-fns/addDays";
import { fr } from "date-fns/locale/fr";

import type { WorkOrder } from "@/types/models";

import { formatPhoneFr } from "./format";

/** « 10 h », « 10 h 30 » */
export function heureParlee(ms: number): string {
  const d = new Date(ms);
  const m = d.getMinutes();
  return `${d.getHours()} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

/** « aujourd'hui », « demain », « le lundi 14 décembre » */
export function jourParle(ms: number, now: number): string {
  if (isSameDay(ms, now)) return "aujourd'hui";
  if (isSameDay(ms, addDays(now, 1))) return "demain";
  return `le ${format(ms, "EEEE d MMMM", { locale: fr })}`;
}

/** Destinataire du message : le locataire s'il a un téléphone, sinon le contact sur place. */
export function destinataireMessage(
  wo: Pick<WorkOrder, "locataire" | "contactSurPlace">,
): { nom: string; telephone: string } | null {
  const loc = wo.locataire;
  if (loc?.telephone?.trim())
    return { nom: loc.nom?.trim() ?? "", telephone: loc.telephone.trim() };
  const c = wo.contactSurPlace;
  if (c?.telephone?.trim())
    return { nom: c.nom?.trim() ?? "", telephone: c.telephone.trim() };
  return null;
}

export function messageRendezVous(
  wo: Pick<
    WorkOrder,
    "rdv" | "objet" | "bailleur" | "locataire" | "contactSurPlace"
  >,
  entreprise: { sigle: string; telIntervention?: string },
  now: number = Date.now(),
): string {
  const dest = destinataireMessage(wo);
  const sigle = entreprise.sigle.replace(/\./g, "").trim() || "SPM";
  const bonjour = dest?.nom ? `Bonjour ${dest.nom},` : "Bonjour,";
  const quand = wo.rdv
    ? ` ${jourParle(wo.rdv.start, now)} entre ${heureParlee(wo.rdv.start)} et ${heureParlee(wo.rdv.end)}`
    : " prochainement";
  const pour = wo.objet?.trim()
    ? ` pour : ${wo.objet.trim().replace(/\.$/, "")}`
    : "";
  const pourLe = wo.bailleur?.trim()
    ? ` à la demande de ${wo.bailleur.trim()}`
    : "";
  const tel = entreprise.telIntervention?.trim();
  return [
    bonjour,
    `la société ${sigle} passera${quand}${pour}${pourLe}.`,
    tel
      ? `En cas d'empêchement, merci de nous prévenir au ${formatPhoneFr(tel) || tel}.`
      : "En cas d'empêchement, merci de nous prévenir en répondant à ce message.",
    `Cordialement, ${sigle}`,
  ].join("\n");
}

/** Lien SMS avec le texte prérempli (« & » sur iPhone, « ? » ailleurs). */
export function smsAvecTexte(
  telephone: string,
  texte: string,
  os: string,
): string {
  const num = telephone.replace(/[^\d+]/g, "");
  if (!num) return "";
  return `sms:${num}${os === "ios" ? "&" : "?"}body=${encodeURIComponent(texte)}`;
}
