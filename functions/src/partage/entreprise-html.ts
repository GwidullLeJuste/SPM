// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/** En-tête, RIB et pied de page de l'entreprise pour les PDF (devis, attestations). */
import type { Entreprise } from "./entreprise";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const ENTREPRISE_CSS = `
.ent-sigle { font-family: "Times New Roman", Georgia, serif; font-weight: 800; font-size: 24pt; line-height: 1; }
.ent-nom { font-family: "Times New Roman", Georgia, serif; font-weight: 700; font-size: 10.5pt; margin: 2px 0 6px; }
.ent-l { font-size: 9pt; line-height: 1.45; }
.ent-l b { display: inline-block; min-width: 72px; }
.mentions { text-align: center; font-size: 8pt; color: #333; margin-top: 16px; }
.rib { font-size: 8.5pt; margin-top: 14px; }
`;

export function entrepriseBloc(e: Entreprise): string {
  const l = (label: string, v?: string) =>
    v?.trim()
      ? `<div class="ent-l"><b>${esc(label)}</b> : ${esc(v)}</div>`
      : "";
  return `<div class="ent-sigle">${esc(e.sigle)}</div><div class="ent-nom">${esc(e.nom)}</div>${l("Adresse", e.adresse)}${l("Intervention", e.telIntervention)}${l("Facturation", e.telFacturation)}${l("Email", e.email)}`;
}

export const ribBloc = (e: Entreprise) =>
  e.rib?.trim()
    ? `<div class="rib"><b><u>RIB :</u></b> ${esc(e.rib).replace(/\n/g, "<br>")}</div>`
    : "";

export const mentionsBloc = (e: Entreprise) =>
  e.mentions?.trim() ? `<div class="mentions">${esc(e.mentions)}</div>` : "";

/** Styles communs aux PDF SPM : bandeau bleu, colonne d'infos grise, titres bleus, tableaux, photos. */
export const STYLE_SPM = `
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.bande { background: #1f3a8a; color: #fff; border-radius: 8px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.bande .sigle { font-family: "Times New Roman", Georgia, serif; font-weight: 800; font-size: 22pt; line-height: 1; }
.bande .nom { font-family: "Times New Roman", Georgia, serif; font-size: 10pt; opacity: .9; }
.bande .titre { text-align: right; }
.bande .t1 { font-weight: 800; font-size: 13pt; letter-spacing: .4px; }
.bande .t2 { font-size: 9pt; opacity: .9; margin-top: 2px; }
.coords { font-size: 8.5pt; color: #4b5563; text-align: center; margin: 5px 0 12px; }
.corps { display: flex; gap: 14px; align-items: flex-start; }
.gauche { width: 32%; flex-shrink: 0; background: #f3f4f6; border-radius: 8px; padding: 10px; font-size: 9.5pt; }
.champ { margin-bottom: 8px; break-inside: avoid; }
.champ .l { color: #6b7280; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .6px; }
.champ .v { font-weight: 600; }
h2 { font-size: 11pt; color: #1f3a8a; border-bottom: 1.5px solid #1f3a8a; padding-bottom: 2px; margin: 0 0 5px; break-after: avoid; }
h2 ~ h2 { margin-top: 12px; }
h3 { font-size: 10pt; color: #1f3a8a; margin: 12px 0 5px; break-after: avoid; }
.vide { color: #9ca3af; }
table.grille { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
table.grille th, table.grille td { border: 1px solid #d1d5db; padding: 3px 6px; text-align: left; vertical-align: top; }
table.grille th { background: #eef2ff; }
.n { text-align: right !important; white-space: nowrap; }
.code { white-space: nowrap; font-weight: 600; }
.photos { display: flex; flex-wrap: wrap; gap: 6px; }
.photos figure { margin: 0; width: calc(33.33% - 4px); break-inside: avoid; }
.photos img { width: 100%; height: 115px; object-fit: cover; border-radius: 4px; border: 1px solid #e5e7eb; display: block; }
.photos figcaption { font-size: 8pt; color: #4b5563; margin-top: 2px; }
.droite { flex: 1; min-width: 0; }
`;

/** Champ de la colonne d'infos (rien si la valeur est vide). */
export const champ = (label: string, value: string | undefined | null) =>
  value?.trim()
    ? `<div class="champ"><div class="l">${esc(label)}</div><div class="v">${esc(value.trim())}</div></div>`
    : "";

/** Bandeau bleu (sigle et nom à gauche, titre à droite) puis ligne de coordonnées. */
export function bandeau(
  ent: Entreprise,
  titre: string,
  sousTitre: string,
): string {
  const coords = [
    ent.adresse,
    ent.telIntervention && `Intervention ${ent.telIntervention}`,
    ent.telFacturation && `Facturation ${ent.telFacturation}`,
    ent.email,
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
  return `<div class="bande"><div><div class="sigle">${esc(ent.sigle)}</div><div class="nom">${esc(ent.nom)}</div></div><div class="titre"><div class="t1">${esc(titre)}</div>${sousTitre ? `<div class="t2">${esc(sousTitre)}</div>` : ""}</div></div>${coords ? `<div class="coords">${coords}</div>` : ""}`;
}
