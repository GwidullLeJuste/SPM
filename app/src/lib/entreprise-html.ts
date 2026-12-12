/** En-tête, RIB et pied de page de l'entreprise pour les PDF (devis, attestations). */
import type { Entreprise } from '@/constants/entreprise';

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const ENTREPRISE_CSS = `
.ent-sigle { font-family: "Times New Roman", Georgia, serif; font-weight: 800; font-size: 24pt; line-height: 1; }
.ent-nom { font-family: "Times New Roman", Georgia, serif; font-weight: 700; font-size: 10.5pt; margin: 2px 0 6px; }
.ent-l { font-size: 9pt; line-height: 1.45; }
.ent-l b { display: inline-block; min-width: 72px; }
.mentions { text-align: center; font-size: 8pt; color: #333; margin-top: 16px; }
.rib { font-size: 8.5pt; margin-top: 14px; }
`;

export function entrepriseBloc(e: Entreprise): string {
  const l = (label: string, v?: string) => (v?.trim() ? `<div class="ent-l"><b>${esc(label)}</b> : ${esc(v)}</div>` : '');
  return `<div class="ent-sigle">${esc(e.sigle)}</div><div class="ent-nom">${esc(e.nom)}</div>${l('Adresse', e.adresse)}${l('Intervention', e.telIntervention)}${l('Facturation', e.telFacturation)}${l('Email', e.email)}`;
}

export const ribBloc = (e: Entreprise) => (e.rib?.trim() ? `<div class="rib"><b><u>RIB :</u></b> ${esc(e.rib).replace(/\n/g, '<br>')}</div>` : '');

export const mentionsBloc = (e: Entreprise) => (e.mentions?.trim() ? `<div class="mentions">${esc(e.mentions)}</div>` : '');
