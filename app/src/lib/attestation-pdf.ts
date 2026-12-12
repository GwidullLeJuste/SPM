/**
 * Attestation → page HTML A4 imprimable (PDF) : infos du bon, constat, défauts,
 * compte-rendu, pièces (codes BPU), mesures, photos, signatures de l'intervenant
 * et de la personne présente, cachet de l'entreprise.
 */
import { ENTREPRISE_DEFAUT, type Entreprise } from '@/constants/entreprise';
import type { PhotoKind, Report } from '@/types/models';

import { ENTREPRISE_CSS, entrepriseBloc, mentionsBloc } from './entreprise-html';

import { SIGNATAIRE_LABELS } from './attestation';
import { formatAdresse, formatEuro, formatPhoneFr, lineTotalHT } from './format';

export type PdfPhoto = { kind: PhotoKind; src: string; legende?: string };

/** jj/mm/aaaa */
const dateFr = (d: string | number) => {
  const x = typeof d === 'number' ? new Date(d) : new Date(`${d}T12:00:00`);
  return Number.isNaN(x.getTime()) ? String(d) : `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
};

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const para = (v: string | undefined | null) => (v?.trim() ? esc(v.trim()).replace(/\n/g, '<br>') : '<span class="vide">—</span>');

/** « Attestation - Dupont Marie - Julien Ferrand » (sans caractères interdits dans un nom de fichier). */
export function attestationFileName(r: Pick<Report, 'locataire' | 'residence' | 'numeroBon' | 'intervenant'> & { type?: Report['type'] }): string {
  const qui = r.locataire?.nom?.trim() || r.residence?.trim() || (r.numeroBon ? `BT ${r.numeroBon}` : '');
  const parts = [r.type === 'devis' ? 'Devis' : 'Attestation', qui, r.intervenant?.nom?.trim()].filter(Boolean) as string[];
  return parts.join(' - ').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const PHOTO_TITLES: Record<PhotoKind, string> = {
  defaut: 'Défauts constatés au préalable',
  avant: "Avant l'intervention",
  apres: "Après l'intervention",
};

function photosBlock(photos: PdfPhoto[], kind: PhotoKind): string {
  const list = photos.filter((p) => p.kind === kind);
  if (!list.length) return '';
  return `<div class="photos">${list.map((p) => `<img src="${esc(p.src)}" alt="">`).join('')}</div>`;
}

const row = (label: string, value: string) => (value.trim() ? `<tr><th>${esc(label)}</th><td>${value}</td></tr>` : '');

export function attestationHtml(r: Report, opts: { photos?: PdfPhoto[]; cachet?: string | null; entreprise?: Entreprise } = {}): string {
  const ent = opts.entreprise ?? ENTREPRISE_DEFAUT;
  const photos = opts.photos ?? [];
  const loc = r.locataire;
  const gest = r.gestionnaire;
  const sig = r.signature;
  const inter = r.intervenant;
  const lignes = r.lignes ?? [];
  const mesures = (r.mesures ?? []).filter((m) => m.element?.trim() || m.largeur || m.hauteur || m.note?.trim());
  const terminee = r.etatIntervention !== 'a_reprendre';
  const devis = r.type === 'devis';
  const totalHT = lignes.reduce((t, l) => t + lineTotalHT(l), 0);

  const infos = [
    row('Bailleur', esc(r.bailleur)),
    row('N° de bon', esc(r.numeroBon)),
    row('Résidence', esc(r.residence)),
    row('Adresse', esc(formatAdresse(r.adresse))),
    row('Locataire', esc([loc?.nom, loc?.telephone ? formatPhoneFr(loc.telephone) : ''].filter(Boolean).join(' · '))),
    row('Gestionnaire', esc([gest?.nom, gest?.telephone ? formatPhoneFr(gest.telephone) : ''].filter(Boolean).join(' · '))),
    row('Intervenant', esc(inter?.nom ?? '')),
    row(devis ? 'Date du devis' : "Date d'intervention", esc(dateFr(r.dateIntervention))),
  ].join('');

  const lignesHtml = devis && lignes.length
    ? `<table class="grille"><thead><tr><th>Code</th><th>Désignation</th><th class="n">Qté</th><th>Unité</th><th class="n">PU HT</th><th class="n">Total HT</th></tr></thead><tbody>${lignes
        .map((l) => `<tr><td class="code">${esc(l.code ?? '')}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}</td><td>${esc(l.unite ?? '')}</td><td class="n">${esc(formatEuro(l.prixUnitaireHT))}</td><td class="n">${esc(formatEuro(lineTotalHT(l)))}</td></tr>`)
        .join('')}</tbody><tfoot><tr><th colspan="5" class="n">Total HT</th><td class="n">${esc(formatEuro(totalHT))}</td></tr><tr><th colspan="5" class="n">TVA ${esc(r.tauxTVA)} %</th><td class="n">${esc(formatEuro(totalHT * r.tauxTVA / 100))}</td></tr><tr><th colspan="5" class="n">Total TTC</th><td class="n"><b>${esc(formatEuro(totalHT * (1 + r.tauxTVA / 100)))}</b></td></tr></tfoot></table>`
    : lignes.length
    ? `<table class="grille"><thead><tr><th>Code</th><th>Désignation</th><th class="n">Qté</th><th>Unité</th></tr></thead><tbody>${lignes
        .map((l) => `<tr><td class="code">${esc(l.code ?? '')}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}</td><td>${esc(l.unite ?? '')}</td></tr>`)
        .join('')}</tbody></table>`
    : '';

  const mesuresHtml = mesures.length
    ? `<table class="grille"><thead><tr><th>Élément</th><th class="n">Largeur (cm)</th><th class="n">Hauteur (cm)</th><th>Note</th></tr></thead><tbody>${mesures
        .map((m) => `<tr><td>${esc(m.element)}</td><td class="n">${esc(m.largeur ?? '')}</td><td class="n">${esc(m.hauteur ?? '')}</td><td>${esc(m.note ?? '')}</td></tr>`)
        .join('')}</tbody></table>`
    : '';

  const sigQui = sig ? [sig.qualite?.trim() || SIGNATAIRE_LABELS[sig.signataire], sig.nom].filter(Boolean).join(' : ') : '';
  const sigCoord = sig ? [sig.telephone ? formatPhoneFr(sig.telephone) : '', sig.mail ?? ''].filter(Boolean).join(' · ') : '';

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(attestationFileName(r))}</title><style>
@page { size: A4; margin: 14mm 13mm; }
* { box-sizing: border-box; }
body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111827; font-size: 11pt; line-height: 1.4; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111827; padding-bottom: 6px; margin-bottom: 12px; }
h1 { font-size: 15pt; margin: 0; text-align: right; letter-spacing: .5px; }
h1 small { display: block; font-size: 10pt; font-weight: 500; color: #4b5563; letter-spacing: 0; }
h2 { font-size: 11.5pt; margin: 14px 0 5px; padding-bottom: 2px; border-bottom: 1px solid #d1d5db; break-after: avoid; }
table.infos { width: 100%; border-collapse: collapse; }
table.infos th { text-align: left; width: 34%; font-weight: 600; color: #374151; padding: 2px 8px 2px 0; vertical-align: top; }
table.infos td { padding: 2px 0; }
table.grille { width: 100%; border-collapse: collapse; font-size: 10pt; }
table.grille th, table.grille td { border: 1px solid #d1d5db; padding: 4px 6px; text-align: left; vertical-align: top; }
table.grille th { background: #f3f4f6; }
.n { text-align: right !important; white-space: nowrap; }
.code { white-space: nowrap; font-weight: 600; }
.etat { padding: 6px 10px; border-radius: 6px; font-weight: 600; }
.ok { background: #ecfdf5; color: #065f46; }
.ko { background: #fff7ed; color: #9a3412; }
.vide { color: #9ca3af; }
.photos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.photos img { width: 31%; height: 150px; object-fit: cover; border-radius: 4px; border: 1px solid #e5e7eb; }
.signatures { display: flex; gap: 14px; margin-top: 8px; break-inside: avoid; }
.sig { flex: 1; border: 1px solid #d1d5db; border-radius: 6px; padding: 8px; min-height: 150px; }
.sig .t { font-weight: 700; font-size: 10pt; }
.sig .c { font-size: 9pt; color: #4b5563; }
.sig img.trace { display: block; max-width: 100%; height: 80px; object-fit: contain; margin-top: 4px; }
.sig img.cachet { display: block; max-width: 100%; max-height: 95px; object-fit: contain; margin-top: 6px; }
${ENTREPRISE_CSS}
footer { margin-top: 12px; font-size: 8.5pt; color: #6b7280; }
</style></head><body>
<header><div>${entrepriseBloc(ent)}</div><h1>${devis ? 'DEVIS' : "ATTESTATION D'INTERVENTION"}<small>${esc(inter?.nom ? `Intervenant : ${inter.nom}` : '')}</small></h1></header>
<table class="infos">${infos}</table>
${r.objet?.trim() ? `<h2>Objet de la demande</h2><div>${para(r.objet)}</div>` : ''}
<h2>Constat</h2><div>${para(r.constat)}</div>
${r.defautsConstates?.trim() || photos.some((p) => p.kind === 'defaut') ? `<h2>${PHOTO_TITLES.defaut}</h2><div>${para(r.defautsConstates)}</div>${photosBlock(photos, 'defaut')}` : ''}
<h2>${devis ? 'Travaux proposés' : "Compte-rendu de l'intervention"}</h2><div>${para(r.travauxRealises)}</div>
${devis ? '' : `<div class="etat ${terminee ? 'ok' : 'ko'}" style="margin-top:8px">${terminee ? 'Intervention terminée' : `Intervention à reprendre — reste à faire : ${esc(r.resteAFaire ?? '')}`}</div>`}
${lignesHtml ? `<h2>${devis ? 'Détail du devis' : 'Pièces remplacées et prestations'}</h2>${lignesHtml}` : ''}
${mesuresHtml ? `<h2>Mesures</h2>${mesuresHtml}` : ''}
${photos.some((p) => p.kind === 'avant') ? `<h2>Photos ${PHOTO_TITLES.avant.toLowerCase()}</h2>${photosBlock(photos, 'avant')}` : ''}
${photos.some((p) => p.kind === 'apres') ? `<h2>Photos ${PHOTO_TITLES.apres.toLowerCase()}</h2>${photosBlock(photos, 'apres')}` : ''}
${devis ? `<div class="signatures"><div class="sig"><div class="t">L'entreprise</div>${opts.cachet ? `<img class="cachet" src="${esc(opts.cachet)}" alt="Cachet de l'entreprise">` : ''}</div><div class="sig"><div class="t">Bon pour accord</div><div class="c">Date et signature</div></div></div>` : `<h2>Signatures</h2>
<div class="signatures">
  <div class="sig"><div class="t">L'intervenant${inter?.nom ? ` : ${esc(inter.nom)}` : ''}</div>
    ${inter?.image ? `<img class="trace" src="${esc(inter.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${opts.cachet ? `<img class="cachet" src="${esc(opts.cachet)}" alt="Cachet de l'entreprise">` : ''}
  </div>
  <div class="sig"><div class="t">${esc(sigQui || 'Signataire')}</div>${sigCoord ? `<div class="c">${esc(sigCoord)}</div>` : ''}
    ${sig?.image ? `<img class="trace" src="${esc(sig.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${sig?.signedAt ? `<div class="c">Signé le ${esc(dateFr(sig.signedAt))}</div>` : ''}
  </div>
</div>`}
<footer>Document établi le ${esc(dateFr(Date.now()))}.</footer>
${mentionsBloc(ent)}
</body></html>`;
}
