/**
 * Devis → page HTML A4 (PDF) à la mise en page SPM :
 * titre = nom du fichier, cadre entreprise / bailleur, localisation, constat,
 * détail des prestations par poste (codes BPU), récapitulatif, puis photos légendées.
 */
import { ENTREPRISE_DEFAUT, type Entreprise } from '@/constants/entreprise';
import type { Report, ReportLine } from '@/types/models';

import type { PdfPhoto } from './attestation-pdf';
import { ENTREPRISE_CSS, entrepriseBloc, mentionsBloc, ribBloc } from './entreprise-html';
import { formatAdresse, formatEuro, formatPhoneFr, lineTotalHT } from './format';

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

const part = (v: string | undefined | null) =>
  (v ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** « Devis_Residence_Logt_123_Nom_Prenom » */
export function devisFileName(r: Pick<Report, 'residence' | 'logement' | 'locataire' | 'numeroBon'>): string {
  const logt = r.logement?.match(/\d{3,}/)?.[0];
  return ['Devis', part(r.residence), logt ? `Logt_${logt}` : '', part(r.locataire?.nom) || (r.numeroBon ? `BT_${part(r.numeroBon)}` : '')]
    .filter(Boolean)
    .join('_');
}

/** Lignes regroupées par poste (les lignes sans poste à la fin). */
export function devisGroupes(r: Pick<Report, 'postes' | 'lignes'>): { titre: string; description: string; lignes: ReportLine[] }[] {
  const postes = r.postes ?? [];
  const groupes = postes.map((p, i) => ({ ...p, lignes: r.lignes.filter((l) => l.poste === i) }));
  const libres = r.lignes.filter((l) => l.poste === undefined || l.poste === null || l.poste >= postes.length);
  if (libres.length) groupes.push({ titre: postes.length ? 'Autres prestations' : '', description: '', lignes: libres });
  return groupes;
}

const lignesTotal = (ls: ReportLine[]) => ls.reduce((t, l) => t + lineTotalHT(l), 0);

export function devisHtml(r: Report, opts: { photos?: PdfPhoto[]; etabliPar?: string; entreprise?: Entreprise } = {}): string {
  const ent = opts.entreprise ?? ENTREPRISE_DEFAUT;
  const title = devisFileName(r);
  const loc = r.locataire;
  const gest = r.gestionnaire;
  const groupes = devisGroupes(r);
  const totalHT = lignesTotal(r.lignes);
  const photos = opts.photos ?? [];

  const locRow = (label: string, value: string) => (value.trim() ? `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>` : '');
  const constat = (r.constat ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `<div>${l.startsWith('•') ? '' : '• '}${esc(l)}</div>`)
    .join('');

  const rows = groupes
    .map((g, i) => {
      const head = g.titre || g.description
        ? `<tr class="poste"><td>${i + 1}</td><td></td><td>${g.titre ? `<b>${esc(g.titre)}</b>` : ''}${g.description ? `<div>${esc(g.description).replace(/\n/g, '<br>')}</div>` : ''}</td><td></td><td></td><td class="n"><b>${esc(formatEuro(lignesTotal(g.lignes)))}</b></td></tr>`
        : '';
      const lines = g.lignes
        .map(
          (l) =>
            `<tr><td></td><td>${esc(l.code ?? '')}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}${l.unite && !/^(u|unite|unité|forfait|ens)$/i.test(l.unite) ? ` ${esc(l.unite)}` : ''}</td><td class="n">${esc(formatEuro(l.prixUnitaireHT))}</td><td class="n">${esc(formatEuro(lineTotalHT(l)))}</td></tr>`,
        )
        .join('');
      return head + lines;
    })
    .join('');

  const photosHtml = photos.length
    ? `<div class="photos">${photos
        .map((p) => `<figure><figcaption>Photo – ${esc(p.legende || 'état actuel')}</figcaption><img src="${esc(p.src)}" alt=""></figure>`)
        .join('')}</div>`
    : '';

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page { size: A4; margin: 15mm 14mm; }
* { box-sizing: border-box; }
body { font-family: Arial, "Liberation Sans", Helvetica, sans-serif; color: #000; font-size: 9.5pt; line-height: 1.35; margin: 0; }
h1 { text-align: center; font-size: 14pt; margin: 4px 0 16px; }
h2 { font-size: 12pt; margin: 14px 0 8px 6px; break-after: avoid; }
table { width: 100%; border-collapse: collapse; }
td, th { border: 1px solid #777; padding: 4px 6px; vertical-align: top; text-align: left; }
.entete td { width: 50%; padding: 5px 7px; }
.loc th { width: 27%; background: #eee; }
.presta th { background: #ddd; }
.presta td:nth-child(1) { width: 5%; } .presta td:nth-child(2) { width: 9%; }
.presta td:nth-child(4), .presta td:nth-child(5), .presta td:nth-child(6) { width: 10%; }
.n { text-align: right !important; white-space: nowrap; }
.constat { margin: 0 6px; }
.recap { width: 39%; margin-left: auto; margin-top: 10px; }
.recap td { font-size: 11pt; font-weight: 700; border: 1.5px solid #000; }
.recap td.fin { font-weight: 400; font-size: 10pt; }
.photos { break-before: page; display: flex; flex-wrap: wrap; gap: 12px 30px; padding: 0 4px; }
figure { margin: 0; width: 46%; break-inside: avoid; }
figcaption { font-weight: 700; font-size: 9pt; margin-bottom: 6px; }
${ENTREPRISE_CSS}
.entete .droite p { margin: 0 0 3px; }
figure img { display: block; width: 80%; height: 330px; object-fit: cover; margin: 0 auto; }
</style></head><body>
<h1>${esc(title)}</h1>
<table class="entete"><tr>
<td>${entrepriseBloc(ent)}</td>
<td class="droite">${r.numeroDevis ? `<p><b>Devis N° :</b> ${esc(r.numeroDevis)}</p>` : ''}<p><b>${esc(ent.ville || 'Nice')} le,</b> ${esc(dateFr(r.dateIntervention))}</p>${opts.etabliPar ? `<p>Établi par : ${esc(opts.etabliPar)}</p>` : ''}<br><b>${esc((r.bailleur || '').toUpperCase())}</b>${gest?.nom ? `<br>${esc(gest.role === 'Émetteur' ? 'Émetteur' : 'Gestionnaire')} : ${esc(gest.nom)}${gest.telephone ? ` – ${esc(formatPhoneFr(gest.telephone))}` : ''}` : ''}${r.numeroBon ? `<br>Bon de travaux n° : ${esc(r.numeroBon)}` : ''}</td>
</tr></table>
<h2>Localisation</h2>
<table class="loc">
${locRow('Résidence', r.residence)}
${locRow('Adresse du logement', formatAdresse(r.adresse))}
${locRow('Bâtiment / Escalier / Étage', r.batiment ?? '')}
${locRow('Logement', r.logement ?? '')}
${locRow('Occupant', [loc?.nom, loc?.telephone ? formatPhoneFr(loc.telephone) : ''].filter(Boolean).join(' – '))}
${locRow('Objet', r.objet ?? '')}
</table>
${constat ? `<h2>Constat</h2><div class="constat">${constat}</div>` : ''}
<h2>Détail des prestations</h2>
<table class="presta"><thead><tr><th>N°</th><th>Code</th><th>Désignation</th><th class="n">Qté</th><th class="n">PU HT</th><th class="n">Total HT</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Récapitulatif</h2>
<table class="recap"><tr><td>Total H.T.</td><td class="n">${esc(formatEuro(totalHT))}</td></tr><tr><td class="fin">TVA ${esc(r.tauxTVA)} %</td><td class="n fin">${esc(formatEuro(totalHT * r.tauxTVA / 100))}</td></tr><tr><td>Total T.T.C.</td><td class="n">${esc(formatEuro(totalHT * (1 + r.tauxTVA / 100)))}</td></tr></table>
${ribBloc(ent)}
${mentionsBloc(ent)}
${photosHtml}
</body></html>`;
}
