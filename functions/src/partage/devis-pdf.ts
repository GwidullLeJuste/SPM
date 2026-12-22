// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Devis → page HTML A4 (PDF) au style SPM des attestations : bandeau bleu, colonne
 * d'infos (bailleur, localisation, occupant), objet et constat, détail des prestations
 * par poste (codes BPU), récapitulatif, RIB, puis photos légendées.
 */
import { PAGE_A4_CSS } from "./pdf-page";
import { ENTREPRISE_DEFAUT, type Entreprise } from "./entreprise";
import type { Report, ReportLine } from "./models";

import { notePhotosManquantes, type PdfPhoto } from "./attestation-pdf";
import {
  bandeau,
  champ,
  ENTREPRISE_CSS,
  mentionsBloc,
  ribBloc,
  STYLE_SPM,
} from "./entreprise-html";
import {
  formatAdresse,
  formatEuro,
  formatPhoneFr,
  lineTotalHT,
} from "./format";

/** jj/mm/aaaa */
const dateFr = (d: string | number) => {
  const x = typeof d === "number" ? new Date(d) : new Date(`${d}T12:00:00`);
  return Number.isNaN(x.getTime())
    ? String(d)
    : `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
};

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

/** « Devis_Residence_Logt_123_Nom_Prenom » */
export function devisFileName(
  r: Pick<Report, "residence" | "logement" | "locataire" | "numeroBon">,
): string {
  const logt = r.logement?.match(/\d{3,}/)?.[0];
  return [
    "Devis",
    part(r.residence),
    logt ? `Logt_${logt}` : "",
    part(r.locataire?.nom) || (r.numeroBon ? `BT_${part(r.numeroBon)}` : ""),
  ]
    .filter(Boolean)
    .join("_");
}

/** Lignes regroupées par poste (les lignes sans poste à la fin). */
export function devisGroupes(
  r: Pick<Report, "postes" | "lignes">,
): { titre: string; description: string; lignes: ReportLine[] }[] {
  const postes = r.postes ?? [];
  const groupes = postes.map((p, i) => ({
    ...p,
    lignes: r.lignes.filter((l) => l.poste === i),
  }));
  const libres = r.lignes.filter(
    (l) =>
      l.poste === undefined || l.poste === null || l.poste >= postes.length,
  );
  if (libres.length)
    groupes.push({
      titre: postes.length ? "Autres prestations" : "",
      description: "",
      lignes: libres,
    });
  return groupes;
}

const lignesTotal = (ls: ReportLine[]) =>
  ls.reduce((t, l) => t + lineTotalHT(l), 0);

/** Devis : même style que les attestations (bandeau bleu, colonne d'infos), puis prestations, récapitulatif, RIB et photos. */
export function devisHtml(
  r: Report,
  opts: {
    photos?: PdfPhoto[];
    photosManquantes?: number;
    etabliPar?: string;
    entreprise?: Entreprise;
    /** Version technicien : ni prix, ni totaux, ni RIB */
    sansPrix?: boolean;
  } = {},
): string {
  const sansPrix = !!opts.sansPrix;
  const ent = opts.entreprise ?? ENTREPRISE_DEFAUT;
  const title = devisFileName(r);
  const loc = r.locataire;
  const gest = r.gestionnaire;
  const groupes = devisGroupes(r);
  const totalHT = lignesTotal(r.lignes);
  const photos = opts.photos ?? [];
  const tel = (t?: string | null) => (t ? formatPhoneFr(t) : "");

  const colonne = [
    champ("Bailleur", r.bailleur),
    champ(
      gest?.role === "Émetteur" ? "Émetteur" : "Gestionnaire",
      [gest?.nom, tel(gest?.telephone)].filter(Boolean).join(" · "),
    ),
    champ("N° de bon", r.numeroBon),
    champ("Résidence", r.residence),
    champ("Adresse", formatAdresse(r.adresse)),
    champ("Bâtiment / Escalier / Étage", r.batiment),
    champ("Logement", r.logement),
    champ(
      "Occupant",
      [loc?.nom, tel(loc?.telephone)].filter(Boolean).join(" · "),
    ),
  ].join("");

  const constat = (r.constat ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `<div>${l.startsWith("•") ? "" : "• "}${esc(l)}</div>`)
    .join("");

  const rows = groupes
    .map((g, i) => {
      const head =
        g.titre || g.description
          ? `<tr class="poste"><td>${i + 1}</td><td></td><td>${g.titre ? `<b>${esc(g.titre)}</b>` : ""}${g.description ? `<div>${esc(g.description).replace(/\n/g, "<br>")}</div>` : ""}</td><td></td>${sansPrix ? "" : `<td></td><td class="n"><b>${esc(formatEuro(lignesTotal(g.lignes)))}</b></td>`}</tr>`
          : "";
      const lines = g.lignes
        .map(
          (l) =>
            `<tr><td></td><td class="code">${esc(l.code ?? "")}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}${l.unite && !/^(u|unite|unité|forfait|ens)$/i.test(l.unite) ? ` ${esc(l.unite)}` : ""}</td>${sansPrix ? "" : `<td class="n">${esc(formatEuro(l.prixUnitaireHT))}</td><td class="n">${esc(formatEuro(lineTotalHT(l)))}</td>`}</tr>`,
        )
        .join("");
      return head + lines;
    })
    .join("");

  const photosHtml = photos.length || opts.photosManquantes
    ? `<div class="pagephotos"><h2>Photos</h2><div class="photos">${photos
        .map(
          (p) =>
            `<figure><img src="${esc(p.src)}" alt=""><figcaption>${esc(p.legende || "État actuel")}</figcaption></figure>`,
        )
        .join("")}</div>${notePhotosManquantes(opts.photosManquantes)}</div>`
    : "";

  const sousTitre = [
    r.numeroDevis ? `N° ${r.numeroDevis}` : "",
    `${ent.ville || "Nice"}, le ${dateFr(r.dateIntervention)}`,
    opts.etabliPar ? `Établi par : ${opts.etabliPar}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111827; font-size: 10.5pt; line-height: 1.42; margin: 0; }
${STYLE_SPM}
${ENTREPRISE_CSS}
.sec { margin-top: 14px; }
.presta td:nth-child(1) { width: 5%; } .presta td:nth-child(2) { width: 10%; }
.presta td:nth-child(4), .presta td:nth-child(5), .presta td:nth-child(6) { width: 11%; }
.presta tr.poste td { background: #f3f4f6; }
.recap { width: 42%; margin: 10px 0 0 auto; border-collapse: collapse; }
.recap td { padding: 5px 8px; border: 1px solid #d1d5db; }
.recap tr.ttc td { background: #1f3a8a; color: #fff; font-weight: 800; font-size: 11.5pt; border-color: #1f3a8a; }
.recap tr.ht td { font-weight: 700; }
.pagephotos { break-before: page; }
.pagephotos .photos figure { width: calc(50% - 3px); }
.pagephotos .photos img { height: 230px; }
${PAGE_A4_CSS}</style></head><body>
${bandeau(ent, "DEVIS", sousTitre)}
<div class="corps">
<div class="gauche">${colonne}</div>
<div class="droite">
${r.objet?.trim() ? `<h2>Objet</h2><div>${esc(r.objet.trim()).replace(/\n/g, "<br>")}</div>` : ""}
${constat ? `<h2>Constat</h2><div>${constat}</div>` : ""}
</div>
</div>
<div class="sec"><h2>Détail des prestations</h2>
<table class="grille presta"><thead><tr><th>N°</th><th>Code</th><th>Désignation</th><th class="n">Qté</th>${sansPrix ? "" : `<th class="n">PU HT</th><th class="n">Total HT</th>`}</tr></thead><tbody>${rows}</tbody></table>
${sansPrix ? "" : `<table class="recap"><tr class="ht"><td>Total H.T.</td><td class="n">${esc(formatEuro(totalHT))}</td></tr><tr><td>TVA ${esc(r.tauxTVA)} %</td><td class="n">${esc(formatEuro((totalHT * r.tauxTVA) / 100))}</td></tr><tr class="ttc"><td>Total T.T.C.</td><td class="n">${esc(formatEuro(totalHT * (1 + r.tauxTVA / 100)))}</td></tr></table>`}
</div>
${sansPrix ? "" : ribBloc(ent)}
${mentionsBloc(ent)}
${photosHtml}
</body></html>`;
}
