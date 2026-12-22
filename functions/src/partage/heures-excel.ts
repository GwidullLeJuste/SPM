// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Remplit le modèle Excel de décompte mensuel (heures-modele.ts) avec les heures d'un
 * technicien. On ne fait qu'écrire dans les cases existantes : mise en page, styles,
 * cases fusionnées, formules et feuilles restent celles du modèle.
 *
 * Feuille d'un mois : D4 établissement, D5 salarié, D9 aménagement ; lignes 13 à 43 = jours
 * (C arrivée, D-E 1re pause, F-G 2e pause, H départ, J absence) ; lignes 48 à 53 = semaines
 * (I : signature). Les résultats des formules sont calculés ici aussi, pour que le fichier
 * s'affiche juste même dans un aperçu qui ne recalcule pas.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";

import { MOTIF_LABELS } from "./absences";
import {
  absenceDuJour,
  debutExercice,
  jourAffiche,
  jourFerie,
  lundiDe,
  NOMS_JOURS,
} from "./heures";
import type { Absence, SemaineHeures } from "./models";

import { MODELE_DECOMPTE_XLSX } from "./heures-modele";

// Gardé ici aussi pour le serveur (functions/src/heures) ; l'écran des heures le prend dans
// heures.ts pour ne charger le modèle Excel qu'à l'export.
export { debutExercice };

/** Année de début de l'exercice du modèle (feuilles « Oct 2026 » à « Sept 2027 ») */
const DEBUT_MODELE = 2026;

/* ---------- Base64 (sans dépendre de atob/btoa) ---------- */

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function depuisBase64(s: string): Uint8Array {
  const propre = s.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((propre.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < propre.length; i += 4) {
    const n =
      (B64.indexOf(propre[i]) << 18) |
      (B64.indexOf(propre[i + 1]) << 12) |
      ((i + 2 < propre.length ? B64.indexOf(propre[i + 2]) : 0) << 6) |
      (i + 3 < propre.length ? B64.indexOf(propre[i + 3]) : 0);
    out[o++] = (n >> 16) & 255;
    if (i + 2 < propre.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < propre.length) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

export function versBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s +=
      B64[(n >> 18) & 63] +
      B64[(n >> 12) & 63] +
      (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") +
      (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return s;
}

/* ---------- Cases ---------- */

function echapper(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Valeur =
  /** Saisie : nombre (heure = fraction de jour, année…) */
  | { nombre: number }
  /** Saisie : texte */
  | { texte: string }
  /** Résultat d'une formule déjà là (la formule ne change pas) */
  | { resultat: number | string };

/** Écrit dans la case `ref`, qui doit exister : seul son contenu change, pas son style. */
export function ecrireCase(xml: string, ref: string, v: Valeur): string {
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
  const m = re.exec(xml);
  if (!m) throw new Error(`Case ${ref} absente du modèle.`);
  const attrs = m[1].replace(/\s+t="[^"]*"/, "").replace(/\s*\/$/, "");
  const formule = /<f[^>]*\/>|<f[^>]*>[\s\S]*?<\/f>/.exec(m[2] ?? "")?.[0];
  let cellule: string;
  if ("nombre" in v)
    cellule = `<c r="${ref}"${attrs}><v>${num(v.nombre)}</v></c>`;
  else if ("texte" in v)
    cellule = v.texte
      ? `<c r="${ref}"${attrs} t="inlineStr"><is><t xml:space="preserve">${echapper(v.texte)}</t></is></c>`
      : `<c r="${ref}"${attrs}/>`;
  else {
    if (!formule) throw new Error(`Case ${ref} sans formule dans le modèle.`);
    cellule =
      typeof v.resultat === "number"
        ? `<c r="${ref}"${attrs}>${formule}<v>${num(v.resultat)}</v></c>`
        : `<c r="${ref}"${attrs} t="str">${formule}<v>${echapper(v.resultat)}</v></c>`;
  }
  return xml.slice(0, m.index) + cellule + xml.slice(m.index + m[0].length);
}

/** Nombre écrit en entier (précision complète : 8:00 ne doit pas s'afficher 7:59) */
function num(n: number): string {
  return String(n);
}

/** Numéro de série Excel d'une date (jours depuis le 30/12/1899) */
export function serieExcel(annee: number, mois: number, jour: number): number {
  return Math.round(
    (Date.UTC(annee, mois - 1, jour) - Date.UTC(1899, 11, 30)) / 86400000,
  );
}

const fraction = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h * 60 + m) / 1440;
};

function iso(annee: number, mois: number, jour: number): string {
  return `${annee}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
}

function dateFr(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export type DonneesDecompte = {
  uid: string;
  /** Nom du salarié (case « Identification du salarié ») */
  nom: string;
  /** Nom de l'entreprise (case « Identification de l'établissement ») */
  etablissement: string;
  semaines: SemaineHeures[];
  absences: Pick<Absence, "uid" | "du" | "au" | "motif">[];
};

/** Remplit la feuille d'un mois. */
function remplirFeuille(
  xml: string,
  annee: number,
  mois: number,
  d: DonneesDecompte,
): string {
  const parLundi = new Map(d.semaines.map((s) => [s.lundi, s]));
  const nbJours = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  const jourSem1 =
    ((new Date(Date.UTC(annee, mois - 1, 1)).getUTCDay() + 6) % 7) + 1;
  const semaineDe = (j: number) => Math.floor((j + jourSem1 - 2) / 7) + 1;

  let x = xml;
  x = ecrireCase(x, "D4", { texte: d.etablissement });
  x = ecrireCase(x, "D5", { texte: d.nom });
  x = ecrireCase(x, "D8", { nombre: annee });
  x = ecrireCase(x, "D9", { texte: "39 h par semaine" });

  const dureeParJour: number[] = [];
  for (let j = 1; j <= 31; j++) {
    const r = 12 + j;
    if (j > nbJours) {
      for (const c of ["A", "B", "I", "K"])
        x = ecrireCase(x, `${c}${r}`, { resultat: "" });
      continue;
    }
    const jourIso = iso(annee, mois, j);
    const a = jourAffiche(
      parLundi.get(lundiDe(jourIso)),
      jourIso,
      absenceDuJour(d.absences, d.uid, jourIso),
    );
    const nomJour = NOMS_JOURS[(jourSem1 - 1 + j - 1) % 7];
    x = ecrireCase(x, `A${r}`, { resultat: serieExcel(annee, mois, j) });
    x = ecrireCase(x, `B${r}`, { resultat: nomJour });
    x = ecrireCase(x, `K${r}`, { resultat: semaineDe(j) });

    const p = a.etat === "rempli" && a.jour ? a.jour.plages : [];
    const cases: Record<string, string | undefined> =
      p.length === 0
        ? {}
        : p.length === 1
          ? { C: p[0].debut, H: p[0].fin }
          : p.length === 2
            ? { C: p[0].debut, D: p[0].fin, E: p[1].debut, H: p[1].fin }
            : {
                C: p[0].debut,
                D: p[0].fin,
                E: p[1].debut,
                F: p[1].fin,
                G: p[2].debut,
                H: p[2].fin,
              };
    for (const c of ["C", "D", "E", "F", "G", "H"]) {
      const h = cases[c];
      x = ecrireCase(
        x,
        `${c}${r}`,
        h ? { nombre: fraction(h) } : { texte: "" },
      );
    }
    x = ecrireCase(x, `J${r}`, {
      texte: a.absence
        ? (MOTIF_LABELS[a.absence] ?? "Absence")
        : a.etat === "ferie"
          ? `Férié (${jourFerie(jourIso)})`
          : "",
    });
    const duree = p.length ? a.minutes / 1440 : null;
    dureeParJour[j] = duree ?? 0;
    x = ecrireCase(x, `I${r}`, { resultat: duree ?? "" });
  }
  x = ecrireCase(x, "I44", {
    resultat: dureeParJour.reduce((t, v) => t + (v ?? 0), 0),
  });

  // Récapitulatif par semaine (semaines du modèle : coupées au début et à la fin du mois)
  for (let k = 1; k <= 6; k++) {
    const r = 47 + k;
    const jours = Array.from({ length: nbJours }, (_, i) => i + 1).filter(
      (j) => semaineDe(j) === k,
    );
    if (!jours.length) {
      for (const c of ["B", "C", "E", "G"])
        x = ecrireCase(x, `${c}${r}`, { resultat: "" });
      x = ecrireCase(x, `I${r}`, { texte: "" });
      continue;
    }
    const total = jours.reduce((t, j) => t + (dureeParJour[j] ?? 0), 0);
    x = ecrireCase(x, `B${r}`, { resultat: serieExcel(annee, mois, jours[0]) });
    x = ecrireCase(x, `C${r}`, {
      resultat: serieExcel(annee, mois, jours[jours.length - 1]),
    });
    x = ecrireCase(x, `E${r}`, { resultat: total });
    // Formule du modèle laissée telle quelle : son résultat est recalculé à l'identique
    const seuil = /MAX\(0,E\d+-(\d+)\/24\)/.exec(xml)?.[1];
    x = ecrireCase(x, `G${r}`, {
      resultat: Math.max(0, total - Number(seuil ?? 35) / 24),
    });
    const s = parLundi.get(lundiDe(iso(annee, mois, jours[0])));
    x = ecrireCase(x, `I${r}`, {
      texte:
        s && s.statut !== "brouillon" && s.signeLe
          ? `Signée le ${dateFr(s.signeLe)}`
          : "",
    });
  }
  return x;
}

const ABREV = [
  "Janv",
  "Févr",
  "Mars",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sept",
  "Oct",
  "Nov",
  "Déc",
];

/** Les 12 mois de l'exercice, dans l'ordre des feuilles du modèle */
export function moisExercice(debut: number): { annee: number; mois: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mois = ((9 + i) % 12) + 1;
    return { annee: mois >= 10 ? debut : debut + 1, mois };
  });
}

/**
 * Fichier .xlsx de l'exercice (octobre → septembre) qui contient le mois demandé, rempli pour
 * un salarié. Renvoie les octets du fichier.
 */
export function fichierDecompte(
  d: DonneesDecompte,
  annee: number,
  mois: number,
  modele: Uint8Array = depuisBase64(MODELE_DECOMPTE_XLSX),
): Uint8Array {
  const fichiers = unzipSync(modele);
  const debut = debutExercice(annee, mois);
  const lire = (n: string) => strFromU8(fichiers[n]);

  // Feuilles dans l'ordre du classeur (nom -> fichier)
  const wb = lire("xl/workbook.xml");
  const rels = lire("xl/_rels/workbook.xml.rels");
  const cible = (rid: string) =>
    new RegExp(
      `Id="${rid}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rid}"`,
    ).exec(rels);
  const feuilles = [
    ...wb.matchAll(
      /<sheet name="([^"]+)" sheetId="\d+"(?: state="hidden")? r:id="(rId\d+)"\/>/g,
    ),
  ]
    .map((m) => {
      const t = cible(m[2]);
      return {
        nom: m[1],
        fichier: `xl/${(t?.[1] ?? t?.[2] ?? "").replace(/^\/?xl\//, "")}`,
      };
    })
    .filter((f) => f.nom !== "Listes");
  if (feuilles.length !== 12) throw new Error("Modèle Excel inattendu.");

  const noms = new Map<string, string>();
  moisExercice(debut).forEach(({ annee: a, mois: m }, i) => {
    const f = feuilles[i];
    fichiers[f.fichier] = strToU8(remplirFeuille(lire(f.fichier), a, m, d));
    const nouveau = `${ABREV[m - 1]} ${a}`;
    if (nouveau !== f.nom) noms.set(f.nom, nouveau);
  });

  // Autre exercice que celui du modèle : seuls les noms des onglets changent d'année
  let wb2 = wb;
  let app = fichiers["docProps/app.xml"] ? lire("docProps/app.xml") : null;
  if (noms.size && debut !== DEBUT_MODELE) {
    const re = new RegExp(
      [...noms.keys()]
        .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|"),
      "g",
    );
    wb2 = wb2.replace(re, (n) => noms.get(n) ?? n);
    if (app) app = app.replace(re, (n) => noms.get(n) ?? n);
  }
  // Excel recalcule à l'ouverture (les formules du modèle restent les mêmes)
  wb2 = wb2.replace(/<calcPr([^>]*?)\s*\/>/, (m, a: string) =>
    a.includes("fullCalcOnLoad") ? m : `<calcPr${a} fullCalcOnLoad="1"/>`,
  );
  fichiers["xl/workbook.xml"] = strToU8(wb2);
  if (app) fichiers["docProps/app.xml"] = strToU8(app);

  const zip: Zippable = {};
  for (const [n, b] of Object.entries(fichiers)) zip[n] = b;
  return zipSync(zip, { level: 6 });
}

/** Nom du fichier : « Heures Ludwig 2026-2027.xlsx » */
export function nomFichierDecompte(
  nom: string,
  annee: number,
  mois: number,
): string {
  const debut = debutExercice(annee, mois);
  const propre = nom.replace(/[\\/:*?"<>|]/g, "").trim() || "salarie";
  return `Heures ${propre} ${debut}-${debut + 1}.xlsx`;
}
