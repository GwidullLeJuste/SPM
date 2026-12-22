// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Heures de travail des techniciens : horaire normal (39 h), semaines du lundi au dimanche,
 * congés repris des absences, heures au-delà de 39 h. Logique pure, sans Firebase.
 */
import type {
  Absence,
  AbsenceMotif,
  JourHeures,
  PlageHoraire,
  SemaineHeures,
} from "./models";

/** Durée normale d'une semaine, en minutes (39 h) */
const SEMAINE_NORMALE = 39 * 60;

/** Plages d'un jour : 3 au plus (colonnes du décompte : arrivée, 2 pauses, départ) */
const PLAGES_MAX = 3;

/** Horaire normal par jour de la semaine (1 = lundi … 7 = dimanche) */
export const HORAIRE_NORMAL: Record<number, PlageHoraire[]> = {
  1: [
    { debut: "08:00", fin: "12:00" },
    { debut: "14:00", fin: "18:00" },
  ],
  2: [
    { debut: "07:30", fin: "12:00" },
    { debut: "12:30", fin: "17:30" },
  ],
  3: [
    { debut: "08:00", fin: "12:00" },
    { debut: "14:00", fin: "18:00" },
  ],
  4: [
    { debut: "07:30", fin: "12:00" },
    { debut: "12:30", fin: "17:30" },
  ],
  5: [{ debut: "08:00", fin: "12:00" }],
  6: [],
  7: [],
};

export const NOMS_JOURS = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];
export const NOMS_MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const MOIS_COURTS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/* ---------- Dates (yyyy-mm-dd, sans fuseau) ---------- */

function enDate(iso: string): Date {
  const [a, m, j] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, j));
}

function enIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function ajouterJours(iso: string, n: number): string {
  const d = enDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return enIso(d);
}

/** 1 = lundi … 7 = dimanche */
export function jourSemaine(iso: string): number {
  return ((enDate(iso).getUTCDay() + 6) % 7) + 1;
}

/** Lundi de la semaine du jour */
export function lundiDe(iso: string): string {
  return ajouterJours(iso, 1 - jourSemaine(iso));
}

/** Année d'octobre de l'exercice qui contient ce mois (octobre → septembre) */
export function debutExercice(annee: number, mois: number): number {
  return mois >= 10 ? annee : annee - 1;
}

/** Les 7 jours de la semaine, du lundi au dimanche */
export function joursDeLaSemaine(lundi: string): string[] {
  return Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
}

/** Date du téléphone en yyyy-mm-dd (heure locale) */
export function aujourdhuiIso(maintenant = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}

/** Lundis des semaines qui touchent le mois (les semaines à cheval comptent entières) */
export function semainesDuMois(annee: number, mois: number): string[] {
  const premier = `${annee}-${String(mois).padStart(2, "0")}-01`;
  const dernier = ajouterJours(
    mois === 12
      ? `${annee + 1}-01-01`
      : `${annee}-${String(mois + 1).padStart(2, "0")}-01`,
    -1,
  );
  const res: string[] = [];
  for (let l = lundiDe(premier); l <= dernier; l = ajouterJours(l, 7))
    res.push(l);
  return res;
}

/** « 14 – 20 déc. » ou « 29 déc. – 4 janv. » */
export function titreSemaine(lundi: string): string {
  const fin = ajouterJours(lundi, 6);
  const [, m1, j1] = lundi.split("-").map(Number);
  const [, m2, j2] = fin.split("-").map(Number);
  const court = (m: number) => MOIS_COURTS[m - 1];
  return m1 === m2
    ? `${j1} – ${j2} ${court(m2)}`
    : `${j1} ${court(m1)} – ${j2} ${court(m2)}`;
}

/** Identifiant Firestore d'une semaine : heures/{uid}_{lundi} */
export function idSemaine(uid: string, lundi: string): string {
  return `${uid}_${lundi}`;
}

/* ---------- Heures ---------- */

const HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function heureValide(h: string): boolean {
  return HEURE.test(h);
}

/** « 07:30 » → 450 */
function enMinutes(h: string): number {
  const m = HEURE.exec(h);
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 450 → « 07:30 » */
export function enHeure(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** 570 → « 9 h 30 », 480 → « 8 h », 0 → « 0 h » */
export function texteDuree(min: number): string {
  const signe = min < 0 ? "−" : "";
  const a = Math.abs(Math.round(min));
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `${signe}${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

/** Durée d'une plage (si la fin passe minuit, compte jusqu'au lendemain) */
function dureePlage(p: PlageHoraire): number {
  const d = enMinutes(p.debut);
  const f = enMinutes(p.fin);
  if (Number.isNaN(d) || Number.isNaN(f)) return 0;
  return f >= d ? f - d : f + 1440 - d;
}

/** Plages lisibles : la base accepte n'importe quoi dans un jour, le décompte ne doit pas planter */
function plagesSures(v: unknown): PlageHoraire[] {
  return Array.isArray(v)
    ? v.filter(
        (p) => typeof p?.debut === "string" && typeof p?.fin === "string",
      )
    : [];
}

export function dureeJour(j: JourHeures | undefined | null): number {
  if (!j || j.absence) return 0;
  return plagesSures(j.plages).reduce((t, p) => t + dureePlage(p), 0);
}

/** Problème dans les plages d'un jour, ou null si tout va bien */
export function erreurPlages(plages: PlageHoraire[]): string | null {
  if (plages.length > PLAGES_MAX)
    return `${PLAGES_MAX} plages au plus par jour.`;
  for (const p of plages)
    if (!heureValide(p.debut) || !heureValide(p.fin))
      return "Heure incomplète.";
  for (const p of plages)
    if (enMinutes(p.fin) <= enMinutes(p.debut))
      return "La fin doit être après le début.";
  for (let i = 1; i < plages.length; i++)
    if (enMinutes(plages[i].debut) < enMinutes(plages[i - 1].fin))
      return "Les plages se chevauchent.";
  return null;
}

/** Plages de l'horaire normal pour ce jour (copie) */
export function journeeNormale(iso: string): PlageHoraire[] {
  return HORAIRE_NORMAL[jourSemaine(iso)].map((p) => ({ ...p }));
}

/** Jour de travail habituel : ni samedi, ni dimanche, ni jour férié */
function estJourTravaille(iso: string): boolean {
  return HORAIRE_NORMAL[jourSemaine(iso)].length > 0 && !jourFerie(iso);
}

/** Dimanche de Pâques (calendrier grégorien) en yyyy-mm-dd */
export function paques(annee: number): string {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
}

/** Jours fériés en France (métropole) : yyyy-mm-dd -> nom */
function joursFeries(annee: number): Record<string, string> {
  const p = paques(annee);
  return {
    [`${annee}-01-01`]: "Jour de l'an",
    [ajouterJours(p, 1)]: "Lundi de Pâques",
    [`${annee}-05-01`]: "Fête du travail",
    [`${annee}-05-08`]: "Victoire 1945",
    [ajouterJours(p, 39)]: "Ascension",
    [ajouterJours(p, 50)]: "Lundi de Pentecôte",
    [`${annee}-07-14`]: "Fête nationale",
    [`${annee}-08-15`]: "Assomption",
    [`${annee}-11-01`]: "Toussaint",
    [`${annee}-11-11`]: "Armistice",
    [`${annee}-12-25`]: "Noël",
  };
}

/** Nom du jour férié, ou null */
export function jourFerie(iso: string): string | null {
  return joursFeries(Number(iso.slice(0, 4)))[iso] ?? null;
}

/** Absence de `uid` ce jour-là (congés, maladie), d'après le planning des absences */
export function absenceDuJour(
  absences: Pick<Absence, "uid" | "du" | "au" | "motif">[],
  uid: string,
  iso: string,
): AbsenceMotif | null {
  return (
    absences.find((a) => a.uid === uid && a.du <= iso && iso <= a.au)?.motif ??
    null
  );
}

export type EtatJour =
  /** Heures notées */
  | "rempli"
  /** Congés ou maladie (noté, ou repris des absences) */
  | "absent"
  /** Jour de travail pas encore rempli */
  | "a_remplir"
  /** Jour férié sans heures */
  | "ferie"
  /** Samedi, dimanche sans heures */
  | "repos";

export interface JourAffiche {
  iso: string;
  jour: JourHeures | null;
  absence: AbsenceMotif | null;
  etat: EtatJour;
  minutes: number;
}

/**
 * Jour tel qu'il s'affiche : ce qui est noté, sinon les congés repris des absences, sinon
 * « à remplir » (jour travaillé) ou « repos ».
 */
export function jourAffiche(
  semaine: Pick<SemaineHeures, "jours"> | null | undefined,
  iso: string,
  absenceAuto: AbsenceMotif | null,
): JourAffiche {
  const lu = semaine?.jours[iso] ?? null;
  const j = lu && { ...lu, plages: plagesSures(lu.plages) };
  if (j?.absence)
    return { iso, jour: j, absence: j.absence, etat: "absent", minutes: 0 };
  if (j?.plages.length)
    return {
      iso,
      jour: j,
      absence: null,
      etat: "rempli",
      minutes: dureeJour(j),
    };
  if (!j && absenceAuto)
    return {
      iso,
      jour: null,
      absence: absenceAuto,
      etat: "absent",
      minutes: 0,
    };
  return {
    iso,
    jour: j,
    absence: null,
    etat:
      estJourTravaille(iso) && !j
        ? "a_remplir"
        : jourFerie(iso) && HORAIRE_NORMAL[jourSemaine(iso)].length
          ? "ferie"
          : "repos",
    minutes: 0,
  };
}

/** Les 7 jours affichés d'une semaine */
export function joursAffiches(
  semaine: Pick<SemaineHeures, "jours"> | null | undefined,
  lundi: string,
  uid: string,
  absences: Pick<Absence, "uid" | "du" | "au" | "motif">[],
): JourAffiche[] {
  return joursDeLaSemaine(lundi).map((iso) =>
    jourAffiche(semaine, iso, absenceDuJour(absences, uid, iso)),
  );
}

/** Jours à enregistrer avant de signer : ce qui est noté + les congés repris des absences */
export function joursComplets(
  jours: JourAffiche[],
): Record<string, JourHeures> {
  const res: Record<string, JourHeures> = {};
  for (const j of jours) {
    if (j.jour) res[j.iso] = j.jour;
    else if (j.absence) res[j.iso] = { plages: [], absence: j.absence };
  }
  return res;
}

export function totalSemaine(jours: JourAffiche[]): number {
  return jours.reduce((t, j) => t + j.minutes, 0);
}

/** Heures au-delà de 39 h dans la semaine */
export function auDela(minutesSemaine: number): number {
  return Math.max(0, minutesSemaine - SEMAINE_NORMALE);
}

/** Écart d'un jour avec l'horaire normal (positif = plus que d'habitude) */
export function ecartJour(j: JourAffiche): number {
  if (j.etat !== "rempli") return 0;
  const normal = estJourTravaille(j.iso)
    ? journeeNormale(j.iso).reduce((t, p) => t + dureePlage(p), 0)
    : 0;
  return j.minutes - normal;
}

/** Peut-on signer ? Il faut que chaque jour de travail soit rempli (heures ou absence). */
export function aRemplir(jours: JourAffiche[]): string[] {
  return jours.filter((j) => j.etat === "a_remplir").map((j) => j.iso);
}

/** La semaine est-elle finie (on peut la signer à partir du vendredi) ? */
export function signable(lundi: string, aujourdhui: string): boolean {
  return aujourdhui >= ajouterJours(lundi, 4);
}

/** Un jour au format « Lun 14/12 » */
export function jourCourt(iso: string): { nom: string; date: string } {
  const [, m, j] = iso.split("-");
  return {
    nom: NOMS_JOURS[jourSemaine(iso) - 1].slice(0, 3),
    date: `${j}/${m}`,
  };
}

/** Texte des plages : « 8:00–12:00 · 14:00–18:00 » */
export function textePlages(plages: PlageHoraire[]): string {
  const h = (x: string) => x.replace(/^0(\d)/, "$1");
  return plages.map((p) => `${h(p.debut)}–${h(p.fin)}`).join(" · ");
}

type ResumeMois = {
  /** Semaines du mois (entières), dans l'ordre */
  semaines: {
    lundi: string;
    minutes: number;
    auDela: number;
    statut: SemaineHeures["statut"] | "vide";
  }[];
  minutes: number;
  auDela: number;
};

/** Total et heures au-delà de 39 h d'un mois (les semaines à cheval comptent entières) */
export function resumeMois(
  annee: number,
  mois: number,
  semaines: SemaineHeures[],
  uid: string,
  absences: Pick<Absence, "uid" | "du" | "au" | "motif">[],
): ResumeMois {
  const parLundi = new Map(semaines.map((s) => [s.lundi, s]));
  const lignes = semainesDuMois(annee, mois).map((lundi) => {
    const s = parLundi.get(lundi);
    const min = totalSemaine(joursAffiches(s, lundi, uid, absences));
    return {
      lundi,
      minutes: min,
      auDela: auDela(min),
      statut: s?.statut ?? ("vide" as const),
    };
  });
  return {
    semaines: lignes,
    minutes: lignes.reduce((t, l) => t + l.minutes, 0),
    auDela: lignes.reduce((t, l) => t + l.auDela, 0),
  };
}

/** Mois (1–12) et année du jour */
export function moisDe(iso: string): { annee: number; mois: number } {
  const [a, m] = iso.split("-").map(Number);
  return { annee: a, mois: m };
}

export function titreMois(annee: number, mois: number): string {
  const n = NOMS_MOIS[mois - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} ${annee}`;
}

/** Mois précédent / suivant */
export function decalerMois(
  annee: number,
  mois: number,
  n: number,
): { annee: number; mois: number } {
  const t = annee * 12 + (mois - 1) + n;
  return { annee: Math.floor(t / 12), mois: (t % 12) + 1 };
}

/**
 * Semaines à signer (rappel de Ma journée) : la semaine en cours dès le vendredi, la semaine
 * d'avant, et toute semaine commencée mais pas signée des 5 dernières semaines.
 */
export function semainesASigner(
  semaines: Pick<SemaineHeures, "lundi" | "statut">[],
  aujourdhui: string,
): string[] {
  const cetteSemaine = lundiDe(aujourdhui);
  const parLundi = new Map(semaines.map((s) => [s.lundi, s.statut]));
  const res: string[] = [];
  for (let i = 4; i >= 0; i--) {
    const l = ajouterJours(cetteSemaine, -7 * i);
    if (!signable(l, aujourdhui)) continue;
    const st = parLundi.get(l);
    if (st === "brouillon" || (!st && i <= 1)) res.push(l);
  }
  return res;
}

/**
 * Jours dont les heures manquent (rappel de Ma journée, sans notification) : la veille, et
 * aujourd'hui à partir de 18 h. Seulement les jours de travail sans heures ni absence, dans une
 * semaine pas encore signée.
 */
export function joursHeuresARemplir(
  semaines: Pick<SemaineHeures, "lundi" | "statut" | "jours">[],
  uid: string,
  absences: Pick<Absence, "uid" | "du" | "au" | "motif">[],
  maintenant: Date,
): string[] {
  const auj = aujourdhuiIso(maintenant);
  const jours = [ajouterJours(auj, -1)];
  if (maintenant.getHours() >= 18) jours.push(auj);
  return jours.filter((iso) => {
    const semaine = semaines.find((s) => s.lundi === lundiDe(iso)) ?? null;
    if (semaine && semaine.statut !== "brouillon") return false;
    return (
      jourAffiche(semaine, iso, absenceDuJour(absences, uid, iso)).etat ===
      "a_remplir"
    );
  });
}

/** Qui note ses heures : les techniciens, et le patron qui travaille sur le terrain (pas le patron seul) */
export function noteSesHeures(
  u: { role: string; technicien?: boolean } | null | undefined,
): boolean {
  return (
    !!u &&
    (u.role === "ouvrier" || (u.role === "admin" && u.technicien === true))
  );
}
