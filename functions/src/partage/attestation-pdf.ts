// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Attestation → page HTML A4 imprimable (PDF) : bandeau de l'entreprise, infos du bon
 * en colonne, constat, défauts, compte-rendu, pièces (codes BPU), photos avant /
 * défauts existants / après, signatures de l'intervenant et de la personne présente,
 * cachet de l'entreprise. Les devis ont leur propre mise en page (devis-pdf.ts).
 */
import { PAGE_A4_CSS } from "./pdf-page";
import { ENTREPRISE_DEFAUT, type Entreprise } from "./entreprise";
import type { PhotoKind, Report } from "./models";

import {
  bandeau,
  champ,
  ENTREPRISE_CSS,
  mentionsBloc,
  STYLE_SPM,
} from "./entreprise-html";

import { SIGNATAIRE_LABELS } from "./attestation";
import { formatAdresse, formatPhoneFr } from "./format";

/** Signature tracée, gardée dans le document ; jamais l'adresse d'un site, prévenu à chaque lecture */
export const estTrace = (v: unknown): v is string =>
  typeof v === "string" && v.startsWith("data:image/");

/** Types ou lieux (lib/types-lieux) en texte court ; ce qui n'est pas du texte est ignoré */
const listeTexte = (l: unknown): string =>
  Array.isArray(l)
    ? l
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean)
        .join(", ")
    : "";

export type PdfPhoto = { kind: PhotoKind; src: string; legende?: string };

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

const para = (v: string | undefined | null) =>
  v?.trim()
    ? esc(v.trim()).replace(/\n/g, "<br>")
    : '<span class="vide">—</span>';

/** « Attestation - Dupont Marie - Julien Ferrand » (sans caractères interdits dans un nom de fichier). */
export function attestationFileName(
  r: Pick<Report, "locataire" | "residence" | "numeroBon" | "intervenant"> & {
    type?: Report["type"];
  },
): string {
  const qui =
    r.locataire?.nom?.trim() ||
    r.residence?.trim() ||
    (r.numeroBon ? `BT ${r.numeroBon}` : "");
  const parts = [
    r.type === "devis" ? "Devis" : "Attestation",
    qui,
    r.intervenant?.nom?.trim(),
  ].filter(Boolean) as string[];
  return parts
    .join(" - ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PHOTO_TITLES: Record<PhotoKind, string> = {
  avant: "Photos avant intervention",
  defaut: "Photos des défauts existants",
  apres: "Photos après intervention",
};

/** Ordre des photos : avant, puis défauts déjà présents, puis après. */
const PHOTO_ORDRE: PhotoKind[] = ["avant", "defaut", "apres"];

/** Photos trop lourdes pour tenir dans le PDF du serveur : dit sur le document */
export const notePhotosManquantes = (n: number | undefined): string =>
  n ? `<p>Autres photos (${n}) disponibles sur demande.</p>` : "";

function photosBlock(photos: PdfPhoto[], kind: PhotoKind): string {
  const list = photos.filter((p) => p.kind === kind);
  if (!list.length) return "";
  return `<h3>${PHOTO_TITLES[kind]}</h3><div class="photos">${list
    .map(
      (p) =>
        `<figure><img src="${esc(p.src)}" alt="">${p.legende?.trim() ? `<figcaption>${esc(p.legende.trim())}</figcaption>` : ""}</figure>`,
    )
    .join("")}</div>`;
}

const coord = (nom?: string | null, tel?: string | null) =>
  [nom, tel ? formatPhoneFr(tel) : ""].filter(Boolean).join(" · ");

/** Attestation : en-tête bandeau bleu, colonne d'infos à gauche, contenu à droite, signatures en bas. */
export function attestationHtml(
  r: Report,
  opts: {
    photos?: PdfPhoto[];
    photosManquantes?: number;
    cachet?: string | null;
    entreprise?: Entreprise;
  } = {},
): string {
  const ent = opts.entreprise ?? ENTREPRISE_DEFAUT;
  const photos = opts.photos ?? [];
  const loc = r.locataire;
  const gest = r.gestionnaire;
  const sig = r.signature;
  const inter = r.intervenant;
  const lignes = r.lignes ?? [];
  const mesures = (r.mesures ?? []).filter(
    (m) => m.element?.trim() || m.largeur || m.hauteur || m.note?.trim(),
  );
  const terminee = r.etatIntervention !== "a_reprendre";
  const avis =
    sig?.signataire === "locataire" &&
    r.avisLocataire &&
    (r.avisLocataire.note || r.avisLocataire.texte?.trim())
      ? r.avisLocataire
      : null;
  const note = avis ? Math.max(0, Math.min(5, Math.round(avis.note || 0))) : 0;
  const avisHtml = avis
    ? `<div class="avis"><div class="t">Avis du locataire</div>${
        note
          ? `<div class="etoiles" aria-label="${note} sur 5"><span class="pleine">${"★".repeat(note)}</span><span class="vide">${"★".repeat(5 - note)}</span> <b>${note}/5</b></div>`
          : ""
      }${avis.texte?.trim() ? `<div class="mot">« ${para(avis.texte)} »</div>` : ""}</div>`
    : "";
  const date = dateFr(r.dateIntervention);

  const colonne = [
    champ("Bailleur", r.bailleur),
    champ("N° de bon", r.numeroBon),
    champ("Résidence", r.residence),
    champ("Adresse", formatAdresse(r.adresse)),
    champ("Locataire", coord(loc?.nom, loc?.telephone)),
    champ("Gestionnaire", coord(gest?.nom, gest?.telephone)),
    champ("Intervenant", inter?.nom),
    champ("Date d'intervention", date),
    champ("Type", listeTexte(r.typesElement)),
    champ(
      (r.lieux?.length ?? 0) > 1 ? "Lieux" : "Lieu",
      listeTexte(r.lieux),
    ),
  ].join("");

  const etat = `<div class="etat ${terminee ? "ok" : "ko"}">${terminee ? "Intervention terminée" : "Intervention à reprendre"}</div>${
    !terminee && r.resteAFaire?.trim()
      ? `<div class="reste"><b>Reste à faire :</b> ${para(r.resteAFaire)}</div>`
      : ""
  }`;

  const mesuresHtml = mesures.length
    ? `<div class="champ"><div class="l">Mesures</div>${mesures
        .map((m) => {
          const dims = [m.largeur, m.hauteur]
            .filter((x) => x !== undefined && x !== null && String(x) !== "")
            .join(" × ");
          return `<div class="v">${esc(m.element || "Élément")}${dims ? ` : ${esc(dims)} cm` : ""}${m.note?.trim() ? ` (${esc(m.note.trim())})` : ""}</div>`;
        })
        .join("")}</div>`
    : "";

  const lignesHtml = lignes.length
    ? `<table class="grille"><thead><tr><th>Code</th><th>Désignation</th><th class="n">Qté</th><th>Unité</th></tr></thead><tbody>${lignes
        .map(
          (l) =>
            `<tr><td class="code">${esc(l.code ?? "")}</td><td>${esc(l.designation)}</td><td class="n">${esc(l.quantite)}</td><td>${esc(l.unite ?? "")}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : "";

  const section = (titre: string, corps: string) =>
    `<h2>${esc(titre)}</h2>${corps}`;
  const aDefauts = !!r.defautsConstates?.trim();

  const sigQui = sig
    ? [sig.qualite?.trim() || SIGNATAIRE_LABELS[sig.signataire], sig.nom]
        .filter(Boolean)
        .join(" : ")
    : "";
  const sigCoord = sig
    ? [sig.telephone ? formatPhoneFr(sig.telephone) : "", sig.mail ?? ""]
        .filter(Boolean)
        .join(" · ")
    : "";

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(attestationFileName(r))}</title><style>
body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #111827; font-size: 10.5pt; line-height: 1.42; margin: 0; }
.etat { border-radius: 5px; padding: 4px 8px; font-weight: 700; text-align: center; margin: 4px 0 8px; }
.ok { background: #ecfdf5; color: #065f46; }
.ko { background: #fff7ed; color: #9a3412; }
.reste { margin-bottom: 8px; }
.signatures { display: flex; gap: 12px; margin-top: 14px; break-inside: avoid; }
.sig { flex: 1; border: 1px solid #d1d5db; border-radius: 6px; padding: 8px; min-height: 140px; }
.sig .t { font-weight: 700; font-size: 10pt; }
.sig .c { font-size: 8.5pt; color: #4b5563; }
.sig img.trace { display: block; max-width: 100%; height: 70px; object-fit: contain; margin-top: 4px; }
.avis { margin-top: 6px; border-top: 1px solid #e5e7eb; padding-top: 6px; }
.avis .t { font-weight: 700; font-size: 9.5pt; }
.etoiles { font-size: 13pt; letter-spacing: 1px; }
.etoiles .pleine { color: #e3a008; }
.etoiles .vide { color: #d1d5db; }
.etoiles b { font-size: 9.5pt; color: #111827; letter-spacing: 0; }
.avis .mot { font-size: 9pt; font-style: italic; color: #374151; }
.sig img.cachet { display: block; max-width: 100%; max-height: 90px; object-fit: contain; margin-top: 4px; }
${STYLE_SPM}
${ENTREPRISE_CSS}
${PAGE_A4_CSS}</style></head><body>
${bandeau(ent, "ATTESTATION D'INTERVENTION", [date, inter?.nom ? `Intervenant : ${inter.nom}` : ""].filter(Boolean).join(" · "))}
<div class="corps">
<div class="gauche">${colonne}${etat}${mesuresHtml}</div>
<div class="droite">
${r.objet?.trim() ? section("Objet de la demande", `<div>${para(r.objet)}</div>`) : ""}
${section("Constat", `<div>${para(r.constat)}</div>`)}
${aDefauts ? section("Défauts constatés au préalable", `<div>${para(r.defautsConstates)}</div>`) : ""}
${section("Compte-rendu de l'intervention", `<div>${para(r.travauxRealises)}</div>`)}
${lignesHtml ? section("Pièces remplacées et prestations", lignesHtml) : ""}
${PHOTO_ORDRE.map((k) => photosBlock(photos, k)).join("")}${notePhotosManquantes(opts.photosManquantes)}
</div>
</div>
<div class="signatures">
  <div class="sig"><div class="t">L'intervenant${inter?.nom ? ` : ${esc(inter.nom)}` : ""}</div>
    ${estTrace(inter?.image) ? `<img class="trace" src="${esc(inter?.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${opts.cachet ? `<img class="cachet" src="${esc(opts.cachet)}" alt="Cachet de l'entreprise">` : ""}
  </div>
  <div class="sig"><div class="t">${esc(sigQui || "Signataire")}</div>${sigCoord ? `<div class="c">${esc(sigCoord)}</div>` : ""}
    ${estTrace(sig?.image) ? `<img class="trace" src="${esc(sig?.image)}" alt="">` : '<div class="c">Non signé</div>'}
    ${sig?.signedAt ? `<div class="c">Signé le ${esc(dateFr(sig.signedAt))}</div>` : ""}
    ${avisHtml}
  </div>
</div>
${mentionsBloc(ent)}
</body></html>`;
}
