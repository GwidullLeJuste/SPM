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

const MINUTE = 60_000;

/** Messages tout prêts de la feuille « SMS » ; le technicien relit et envoie lui-même. */
export function messagesRapides(
  wo: Parameters<typeof messageRendezVous>[0],
  entreprise: Parameters<typeof messageRendezVous>[1],
  now: number = Date.now(),
): { id: string; titre: string; texte: string }[] {
  const dest = destinataireMessage(wo);
  const sigle = entreprise.sigle.replace(/\./g, "").trim() || "SPM";
  const bonjour = dest?.nom ? `Bonjour ${dest.nom},` : "Bonjour,";
  const texte = (phrase: string) =>
    `${bonjour}\n${phrase}\nCordialement, ${sigle}`;
  const debut = wo.rdv?.start;
  // « dans N minutes » : le temps qui reste avant le rendez-vous s'il est proche, sinon 15
  const reste = debut ? Math.round((debut - now) / MINUTE) : 0;
  const dans = reste > 0 && reste <= 90 ? Math.max(5, reste) : 15;
  // En retard : une demi-heure après l'heure prévue (ou maintenant), au quart d'heure près
  const quart = 15 * MINUTE;
  // (un rendez-vous d'un autre jour ne compte pas : le retard se dit pour aujourd'hui)
  const base = debut && isSameDay(debut, now) ? Math.max(now, debut) : now;
  const vers = heureParlee(
    Math.ceil((base + 30 * MINUTE) / quart) * quart,
  );
  return [
    {
      id: "arrive",
      titre: `J'arrive dans ${dans} minutes`,
      texte: texte(
        `je suis le technicien de la société ${sigle}, j'arrive dans ${dans} minutes.`,
      ),
    },
    {
      id: "en-bas",
      titre: "Je suis en bas de l'immeuble",
      texte: texte(
        `je suis le technicien de la société ${sigle}, je suis en bas de l'immeuble.`,
      ),
    },
    {
      id: "retard",
      titre: `J'ai du retard, j'arrive vers ${vers}`,
      texte: texte(
        `je suis le technicien de la société ${sigle}. J'ai du retard, j'arrive vers ${vers}. Merci de votre patience.`,
      ),
    },
    {
      id: "rappel",
      titre: "Rappel du rendez-vous",
      texte: messageRendezVous(wo, entreprise, now),
    },
  ];
}
