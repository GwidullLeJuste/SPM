/**
 * Fiche d'un bon de travaux → page HTML A4 (PDF) au style SPM : bandeau bleu,
 * colonne d'infos (bailleur, lieu, occupant, gestionnaire), objet, planning et note.
 * Sert quand le bon n'a pas de fichier d'origine (urgence, saisie à la main).
 */
import { PAGE_A4_CSS } from "@/lib/pdf-page";
import { ENTREPRISE_DEFAUT, type Entreprise } from "@/constants/entreprise";
import type { WorkOrder } from "@/types/models";

import { bandeau, champ, ENTREPRISE_CSS, STYLE_SPM } from "./entreprise-html";
import {
  formatAdresse,
  formatDateLongFr,
  formatPhoneFr,
  formatTime,
  lieuTypeLabel,
  statusLabel,
} from "./format";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const part = (v: string | undefined | null) =>
  (v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

/** « BT_OS-26-123456_Residence » */
export function bonFileName(
  wo: Pick<WorkOrder, "numeroBon" | "residence">,
): string {
  return [
    "BT",
    part(wo.numeroBon.replace(/^\s*BT\b[\s_-]*/i, "")),
    part(wo.residence),
  ]
    .filter(Boolean)
    .join("_");
}

export function bonHtml(
  wo: WorkOrder,
  opts: { entreprise?: Entreprise; noms?: string[] } = {},
): string {
  const ent = opts.entreprise ?? ENTREPRISE_DEFAUT;
  const g = wo.contactSurPlace;
  const rdv = wo.rdv
    ? `${formatDateLongFr(wo.rdv.start)} à ${formatTime(wo.rdv.start)}`
    : "À planifier";
  const gauche = [
    champ("Bailleur", wo.bailleur),
    champ("N° de bon", wo.numeroBon),
    champ("Statut", statusLabel(wo.status)),
    champ("Résidence", wo.residence),
    champ("Adresse", formatAdresse(wo.adresse)),
    champ("Lieu", lieuTypeLabel(wo.lieuType)),
    wo.endroit ? champ("Endroit", wo.endroit) : "",
    wo.locataire
      ? champ(
          "Locataire",
          [
            wo.locataire.nom,
            wo.locataire.telephone && formatPhoneFr(wo.locataire.telephone),
          ]
            .filter(Boolean)
            .join(" · "),
        )
      : "",
    g
      ? champ(
          g.role,
          [g.nom, g.telephone && formatPhoneFr(g.telephone), g.mail]
            .filter(Boolean)
            .join(" · "),
        )
      : "",
    champ("Émis le", wo.dateEmission ? formatDateLongFr(wo.dateEmission) : ""),
    champ("Échéance", wo.dateEcheance ? formatDateLongFr(wo.dateEcheance) : ""),
  ].join("");
  const droite = [
    `<h2>Objet</h2><p>${esc(wo.objet).replace(/\n/g, "<br>")}</p>`,
    `<h2>Intervention</h2><p><b>Rendez-vous :</b> ${esc(rdv)}</p>`,
    opts.noms?.length
      ? `<p><b>Intervenant${opts.noms.length > 1 ? "s" : ""} :</b> ${esc(opts.noms.join(", "))}</p>`
      : "",
    wo.notes?.trim()
      ? `<h2>Note</h2><p>${esc(wo.notes.trim()).replace(/\n/g, "<br>")}</p>`
      : "",
  ].join("");
  const titre = wo.urgence ? "URGENCE" : "BON DE TRAVAUX";
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(bonFileName(wo))}</title><style>${ENTREPRISE_CSS}${STYLE_SPM}${PAGE_A4_CSS}</style></head><body>${bandeau(ent, titre, `N° ${wo.numeroBon} · ${wo.bailleur}`)}<div class="corps"><div class="gauche">${gauche}</div><div class="droite">${droite}</div></div></body></html>`;
}
