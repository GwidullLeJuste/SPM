/**
 * Attestation → page HTML A4 imprimable (PDF) : bandeau de l'entreprise, infos du bon
 * en colonne, constat, défauts, compte-rendu, pièces (codes BPU), photos avant /
 * défauts existants / après, signatures de l'intervenant et de la personne présente,
 * cachet de l'entreprise. Les devis ont leur propre mise en page (devis-pdf.ts).
 */
import { ENTREPRISE_DEFAUT, type Entreprise } from '@/constants/entreprise';
import type { PhotoKind, Report } from '@/types/models';

import { ENTREPRISE_CSS, mentionsBloc } from './entreprise-html';

import { SIGNATAIRE_LABELS } from './attestation';
import { formatAdresse, formatPhoneFr } from './format';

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
  avant: 'Photos avant intervention',
  defaut: 'Photos des défauts existants',
  apres: 'Photos après intervention',
};

/** Ordre des photos : avant, puis défauts déjà présents, puis après. */
const PHOTO_ORDRE: PhotoKind[] = ['avant', 'defaut', 'apres'];

function photosBlock(photos: PdfPhoto[], kind: PhotoKind): string {
  const list = photos.filter((p) => p.kind === kind);
  if (!list.length) return '';
  return `<h3>${PHOTO_TITLES[kind]}</h3><div class="photos">${list
    .map((p) => `<figure><img src="${esc(p.src)}" alt="">${p.legende?.trim() ? `<figcaption>${esc(p.legende.trim())}</figcaption>` : ''}</figure>`)
    .join('')}</div>`;
}

const champ = (label: string, value: string | undefined | null) =>
  value?.trim() ? `<div class="champ"><div class="l">${esc(label)}</div><div class="v">${esc(value.trim())}</div></div>` : '';

const coord = (nom?: string | null, tel?: string | null) => [nom, tel ? formatPhoneFr(tel) : ''].filter(Boolean).join(' · ');

/** Bandeau bleu (sigle et nom à gauche, titre à droite) puis ligne de coordonnées. */
function bandeau(ent: Entreprise, titre: string, sousTitre: string): string {
  const coords = [ent.adresse, ent.telIntervention && `Intervention ${ent.telIntervention}`, ent.telFacturation && `Facturation ${ent.telFacturation}`, ent.email]
    .filter(Boolean)
    .map(esc)
    .join(' · ');
  return `<div class="bande"><div><div class="sigle">${esc(ent.sigle)}</div><div class="nom">${esc(ent.nom)}</div></div><div class="titre"><div class="t1">${esc(titre)}</div>${sousTitre ? `<div class="t2">${esc(sousTitre)}</div>` : ''}</div></div>${coords ? `<div class="coords">${coords}</div>` : ''}`;
}

/** Attestation : en-tête bandeau bleu, colonne d'infos à gauche, contenu à droite, signatures en bas. */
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
  const date = dateFr(r.dateIntervention);

  const colonne = [
    champ('Bailleur', r.bailleur),
    champ('N° de bon', r.numeroBon),
    champ('Résidence', r.residence),
    champ('Adresse', formatAdresse(r.adresse)),
    champ('Locataire', coord(loc?.nom, loc?.telephone)),
    champ('Gestionnaire', coord(gest?.nom, gest?.telephone)),
    champ('Intervenant', inter?.nom),
    champ("Date d'intervention", date),
  ].join('');

  const etat = `<div class="etat ${terminee ? 'ok' : 'ko'}">${terminee ? 'Intervention terminée' : 'Intervention à reprendre'}</div>${
    !terminee && r.resteAFaire?.trim() ? `<div class="reste"><b>Reste à faire :</b> ${para(r.resteAFaire)}</div>` : ''
  }`;

  const mesuresHtml = mesures.length
    ? `<div class="champ"><div class="l">Mesures</div>${mesures
        .map((m) => {
          const dims = [m.largeur, m.hauteur].filter((x) => x !== undefined && x !== null && String(x) !== '').join(' × ');
          return `<div class="v">${esc(m.element || 'Élément')}${dims ? ` : ${esc(dims)} cm` : ''}${m.note?.trim() ? ` (${esc(m.note.trim())})` : ''}</div>`;
        })
        .join('')}</div>`
    : '';

  const lignesHtml = lignes.length
    ? `<table class="grille"><thead><tr><th>Code</th><th>Désignation</th><th class="n">Qté</th><th>Unité</th></tr></thead><tbody>${lignes
        .map((l) => `<tr><td class="code">${esc(l.code ?? '')}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}</td><td>${esc(l.unite ?? '')}</td></tr>`)
        .join('')}</tbody></table>`
    : '';

  const section = (titre: string, corps: string) => `<h2>${esc(titre)}</h2>${corps}`;
  const aDefauts = !!r.defautsConstates?.trim();

  const sigQui = sig ? [sig.qualite?.trim() || SIGNATAIRE_LABELS[sig.signataire], sig.nom].filter(Boolean).join(' : ') : '';
  const sigCoord = sig ? [sig.telephone ? formatPhoneFr(sig.telephone) : '', sig.mail ?? ''].filter(Boolean).join(' · ') : '';

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(attestationFileName(r))}</title><style>
@page { size: A4; margin: 12mm 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111827; font-size: 10.5pt; line-height: 1.42; margin: 0; }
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
.etat { border-radius: 5px; padding: 4px 8px; font-weight: 700; text-align: center; margin: 4px 0 8px; }
.ok { background: #ecfdf5; color: #065f46; }
.ko { background: #fff7ed; color: #9a3412; }
.reste { margin-bottom: 8px; }
.droite { flex: 1; min-width: 0; }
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
.signatures { display: flex; gap: 12px; margin-top: 14px; break-inside: avoid; }
.sig { flex: 1; border: 1px solid #d1d5db; border-radius: 6px; padding: 8px; min-height: 140px; }
.sig .t { font-weight: 700; font-size: 10pt; }
.sig .c { font-size: 8.5pt; color: #4b5563; }
.sig img.trace { display: block; max-width: 100%; height: 70px; object-fit: contain; margin-top: 4px; }
.sig img.cachet { display: block; max-width: 100%; max-height: 90px; object-fit: contain; margin-top: 4px; }
${ENTREPRISE_CSS}
</style></head><body>
${bandeau(ent, "ATTESTATION D'INTERVENTION", [date, inter?.nom ? `Intervenant : ${inter.nom}` : ''].filter(Boolean).join(' · '))}
<div class="corps">
<div class="gauche">${colonne}${etat}${mesuresHtml}</div>
<div class="droite">
${r.objet?.trim() ? section('Objet de la demande', `<div>${para(r.objet)}</div>`) : ''}
${section('Constat', `<div>${para(r.constat)}</div>`)}
${aDefauts ? section('Défauts constatés au préalable', `<div>${para(r.defautsConstates)}</div>`) : ''}
${section("Compte-rendu de l'intervention", `<div>${para(r.travauxRealises)}</div>`)}
${lignesHtml ? section('Pièces remplacées et prestations', lignesHtml) : ''}
${PHOTO_ORDRE.map((k) => photosBlock(photos, k)).join('')}
</div>
</div>
<div class="signatures">
  <div class="sig"><div class="t">L'intervenant${inter?.nom ? ` : ${esc(inter.nom)}` : ''}</div>
    ${inter?.image ? `<img class="trace" src="${esc(inter.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${opts.cachet ? `<img class="cachet" src="${esc(opts.cachet)}" alt="Cachet de l'entreprise">` : ''}
  </div>
  <div class="sig"><div class="t">${esc(sigQui || 'Signataire')}</div>${sigCoord ? `<div class="c">${esc(sigCoord)}</div>` : ''}
    ${sig?.image ? `<img class="trace" src="${esc(sig.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${sig?.signedAt ? `<div class="c">Signé le ${esc(dateFr(sig.signedAt))}</div>` : ''}
  </div>
</div>
${mentionsBloc(ent)}
</body></html>`;
}
