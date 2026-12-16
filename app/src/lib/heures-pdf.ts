/**
 * PDF du décompte mensuel d'un technicien : la même feuille que le modèle Excel (mêmes cases,
 * mêmes totaux, mêmes semaines), avec en plus les signatures de la semaine.
 */
import { MOTIF_LABELS } from "@/lib/absences";
import {
  absenceDuJour,
  jourAffiche,
  jourFerie,
  lundiDe,
  NOMS_JOURS,
  NOMS_MOIS,
  texteDuree,
} from "@/lib/heures";
import type { DonneesDecompte } from "@/lib/heures-excel";
import { PAGE_A4_CSS } from "@/lib/pdf-page";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const hm = (min: number) =>
  `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

export type LigneJour = {
  date: string;
  jour: string;
  cases: (string | null)[];
  minutes: number | null;
  note: string;
};

export type LigneSemaine = {
  numero: number;
  du: string;
  au: string;
  minutes: number;
  /** Heures au-delà du seuil du modèle (35 h, comme la formule de l'Excel) */
  auDela: number;
  signature: string | null;
  signeLe: number | null;
};

/** Contenu d'une feuille mensuelle (le même que celui écrit dans l'Excel) */
export function feuilleMois(
  annee: number,
  mois: number,
  d: DonneesDecompte,
  seuilModele = 35,
): { jours: LigneJour[]; semaines: LigneSemaine[]; total: number } {
  const parLundi = new Map(d.semaines.map((s) => [s.lundi, s]));
  const nb = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  const j1 = ((new Date(Date.UTC(annee, mois - 1, 1)).getUTCDay() + 6) % 7) + 1;
  const semaineDe = (j: number) => Math.floor((j + j1 - 2) / 7) + 1;
  const p2 = (n: number) => String(n).padStart(2, "0");
  const jours: LigneJour[] = [];
  for (let j = 1; j <= nb; j++) {
    const iso = `${annee}-${p2(mois)}-${p2(j)}`;
    const a = jourAffiche(
      parLundi.get(lundiDe(iso)),
      iso,
      absenceDuJour(d.absences, d.uid, iso),
    );
    const p = a.etat === "rempli" && a.jour ? a.jour.plages : [];
    const cases: (string | null)[] =
      p.length === 0
        ? [null, null, null, null, null, null]
        : p.length === 1
          ? [p[0].debut, null, null, null, null, p[0].fin]
          : p.length === 2
            ? [p[0].debut, p[0].fin, p[1].debut, null, null, p[1].fin]
            : [
                p[0].debut,
                p[0].fin,
                p[1].debut,
                p[1].fin,
                p[2].debut,
                p[2].fin,
              ];
    jours.push({
      date: `${p2(j)}/${p2(mois)}/${annee}`,
      jour: NOMS_JOURS[(j1 - 1 + j - 1) % 7],
      cases,
      minutes: p.length ? a.minutes : null,
      note: a.absence
        ? MOTIF_LABELS[a.absence]
        : a.etat === "ferie"
          ? `Férié (${jourFerie(iso)})`
          : "",
    });
  }
  const semaines: LigneSemaine[] = [];
  for (let k = 1; k <= 6; k++) {
    const js = Array.from({ length: nb }, (_, i) => i + 1).filter(
      (j) => semaineDe(j) === k,
    );
    if (!js.length) continue;
    const min = js.reduce((t, j) => t + (jours[j - 1].minutes ?? 0), 0);
    const s = parLundi.get(lundiDe(`${annee}-${p2(mois)}-${p2(js[0])}`));
    const signee = s && s.statut !== "brouillon";
    semaines.push({
      numero: k,
      du: `${p2(js[0])}/${p2(mois)}`,
      au: `${p2(js[js.length - 1])}/${p2(mois)}`,
      minutes: min,
      auDela: Math.max(0, min - seuilModele * 60),
      signature: signee ? (s.signature ?? null) : null,
      signeLe: signee ? (s.signeLe ?? null) : null,
    });
  }
  return {
    jours,
    semaines,
    total: jours.reduce((t, j) => t + (j.minutes ?? 0), 0),
  };
}

export function heuresFileName(
  nom: string,
  annee: number,
  mois: number,
): string {
  const propre = nom.replace(/[\\/:*?"<>|]/g, "").trim() || "salarie";
  return `Heures ${propre} ${NOMS_MOIS[mois - 1]} ${annee}`;
}

export function heuresHtml(
  annee: number,
  mois: number,
  d: DonneesDecompte,
): string {
  const f = feuilleMois(annee, mois, d);
  const nomMois = NOMS_MOIS[mois - 1];
  const ligne = (l: LigneJour) => {
    const dim = l.jour === "Dimanche" ? ' class="dim"' : "";
    return `<tr${dim}><td>${l.date}</td><td>${l.jour}</td>${l.cases
      .map((c) => `<td class="j">${c ?? ""}</td>`)
      .join(
        "",
      )}<td>${l.minutes != null ? hm(l.minutes) : ""}</td><td>${esc(l.note)}</td></tr>`;
  };
  const sem = (s: LigneSemaine) =>
    `<tr><td>Semaine ${s.numero}</td><td>${s.du}</td><td>${s.au}</td><td>${hm(s.minutes)}</td><td>${hm(s.auDela)}</td><td class="sig">${
      s.signature ? `<img src="${esc(s.signature)}" alt="signature"/>` : ""
    }${s.signeLe ? `<span>Signée le ${new Date(s.signeLe).toLocaleDateString("fr-FR")}</span>` : ""}</td></tr>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(
    heuresFileName(d.nom, annee, mois),
  )}</title><style>
${PAGE_A4_CSS}
body{font-family:Arial,Helvetica,sans-serif;font-size:9.5px;color:#111}
h1{font-size:15px;text-align:center;margin:0 0 4px}
.aide{text-align:center;font-style:italic;color:#555;font-size:8px;margin-bottom:10px}
.id{width:100%;border-collapse:collapse;margin-bottom:10px}
.id td{padding:2px 4px}.id td:first-child{font-weight:bold;width:34%}
.id td:last-child{background:#fff5cc;border-bottom:1px solid #bbb}
table.t{width:100%;border-collapse:collapse}
.t th,.t td{border:1px solid #555;padding:2px 3px;text-align:center}
.t th{background:#dce3f0;font-size:8.5px}
.t td.j{background:#fff5cc}
.t tr.dim td{background:#e8e8e8}
.total td{font-weight:bold}
h2{font-size:11px;margin:12px 0 4px}
.sig img{height:22px;vertical-align:middle;margin-right:4px}
.sig span{font-size:8px;color:#333}
.note{font-style:italic;font-size:8px;color:#555;margin-top:3px}
.signatures{display:flex;justify-content:space-between;margin-top:16px;font-weight:bold}
</style></head><body>
<h1>Feuille de décompte mensuel de la durée du travail</h1>
<div class="aide">Établie avec l'application SPM : heures notées et signées chaque semaine par le salarié.</div>
<table class="id">
<tr><td>Identification de l'établissement :</td><td>${esc(d.etablissement)}</td></tr>
<tr><td>Identification du salarié :</td><td>${esc(d.nom)}</td></tr>
<tr><td>Qualification :</td><td></td></tr>
<tr><td>Mois de :</td><td>${nomMois[0].toUpperCase()}${nomMois.slice(1)}</td></tr>
<tr><td>Année :</td><td>${annee}</td></tr>
<tr><td>Aménagement du temps de travail :</td><td>39 h par semaine</td></tr>
</table>
<table class="t"><thead>
<tr><th rowspan="2">Date</th><th rowspan="2">Jour</th><th rowspan="2">Heure de prise de fonction</th><th colspan="2">Pause</th><th colspan="2">Pause</th><th rowspan="2">Heure de départ du travail</th><th rowspan="2">Durée du travail</th><th rowspan="2">Signature du salarié</th></tr>
<tr><th>Début</th><th>Fin</th><th>Début</th><th>Fin</th></tr>
</thead><tbody>
${f.jours.map(ligne).join("\n")}
<tr class="total"><td colspan="8" style="text-align:right">Total du mois</td><td>${hm(f.total)}</td><td></td></tr>
</tbody></table>
<h2>Récapitulatif hebdomadaire</h2>
<table class="t"><thead><tr><th>Semaine</th><th>Du</th><th>Au</th><th>Heures travaillées</th><th>Heures au-delà de 35 h</th><th>Signature du salarié</th></tr></thead>
<tbody>${f.semaines.map(sem).join("\n")}</tbody></table>
<div class="note">La première et la dernière semaine peuvent être incomplètes : leurs heures se cumulent avec celles du mois précédent ou suivant.</div>
<div class="signatures"><span>Signature de l'employeur :</span><span>Signature du salarié :</span></div>
</body></html>`;
}

/** « 82 h 15 » : total du mois affiché dans l'appli */
export function totalMoisTexte(
  annee: number,
  mois: number,
  d: DonneesDecompte,
): string {
  return texteDuree(feuilleMois(annee, mois, d).total);
}
