/**
 * Deux personnes modifient le même document en même temps (bureau et technicien, ou
 * téléphone hors ligne qui revient) : on fusionne champ par champ (logique testée).
 *
 * - « base » : ce que la personne avait sous les yeux avant de modifier ;
 * - « local » : ce qu'elle veut enregistrer ;
 * - « serveur » : ce qui est enregistré maintenant (peut-être modifié entre-temps).
 *
 * Un champ changé d'un seul côté garde ce changement. Les listes de photos s'additionnent.
 * Un même champ changé des deux côtés, différemment, est un conflit : la personne choisit
 * (à l'écran), ou la version du serveur reste et l'autre est gardée dans l'historique.
 */
import { computeTotals } from "./format";

type Donnees = Record<string, unknown>;

/** Listes fusionnées élément par élément (ajouts et retraits des deux côtés). */
const LISTES_FUSIONNEES = new Set(["photos", "photoPaths"]);

/** Comparaison par valeur (ordre des clés et champs vides sans importance). */
export function egal(a: unknown, b: unknown): boolean {
  return cle(a) === cle(b);
}

function cle(v: unknown): string {
  return JSON.stringify(normaliser(v)) ?? "null";
}

function normaliser(v: unknown): unknown {
  // Champ vide ("" / []) = champ absent : les documents lus sont complétés à la lecture
  // (lib/donnees-sures.ts), ce qui ne doit pas passer pour un changement fait ailleurs
  if (v === undefined || v === null || v === "") return null;
  if (Array.isArray(v)) return v.length ? v.map(normaliser) : null;
  if (typeof v === "object") {
    const o = v as Donnees;
    return Object.fromEntries(
      Object.keys(o)
        .filter((k) => normaliser(o[k]) !== null)
        .sort()
        .map((k) => [k, normaliser(o[k])]),
    );
  }
  return v;
}

/** Champs de `apres` qui diffèrent de `avant`. */
export function champsChanges(avant: Donnees, apres: Donnees): string[] {
  return Object.keys(apres).filter((k) => !egal(avant[k], apres[k]));
}

/** Ne garde que certains champs. */
export function choisir(o: Donnees, champs: readonly string[]): Donnees {
  return Object.fromEntries(champs.map((k) => [k, o[k] ?? null]));
}

/** Fusion de deux listes modifiées chacune de son côté depuis `base`. */
export function fusionnerListe(
  base: unknown,
  local: unknown,
  serveur: unknown,
): unknown[] {
  const b = Array.isArray(base) ? base : [];
  const l = Array.isArray(local) ? local : [];
  const s = Array.isArray(serveur) ? serveur : [];
  const dans = (liste: unknown[], x: unknown) => liste.some((y) => egal(x, y));
  const retiresIci = b.filter((x) => !dans(l, x));
  const ajoutsIci = l.filter((x) => !dans(b, x) && !dans(s, x));
  return [...s.filter((x) => !dans(retiresIci, x)), ...ajoutsIci];
}

type Resolution = {
  /** Valeurs à écrire (celles d'ici, fusionnées si besoin) */
  aEcrire: Donnees;
  /** Champs changés des deux côtés, différemment : rien n'est écrit pour eux */
  conflits: string[];
};

/**
 * Pour chaque champ que la personne a modifié (`local`), dit s'il peut être écrit
 * sans effacer le travail de quelqu'un d'autre.
 */
export function resoudre(
  base: Donnees,
  local: Donnees,
  serveur: Donnees,
  /** Autres listes à fusionner pour cette écriture (ex. assignedTo d'un ajout au bon) */
  fusion: readonly string[] = [],
): Resolution {
  const aEcrire: Donnees = {};
  const conflits: string[] = [];
  for (const k of Object.keys(local)) {
    if (egal(serveur[k], base[k]) || egal(serveur[k], local[k])) {
      aEcrire[k] = local[k];
    } else if (LISTES_FUSIONNEES.has(k) || fusion.includes(k)) {
      aEcrire[k] = fusionnerListe(base[k], local[k], serveur[k]);
    } else {
      conflits.push(k);
    }
  }
  return { aEcrire, conflits };
}

/**
 * Fiche ouverte à l'écran quand une modification arrive d'ailleurs : prend tout ce qui a
 * changé ailleurs, garde ce qui a changé ici, et liste les champs changés des deux côtés
 * (la valeur d'ici est gardée en attendant le choix de la personne).
 */
export function rebaser<T extends Donnees>(
  base: T,
  local: T,
  serveur: T,
): { fiche: T; conflits: (keyof T & string)[] } {
  const ici = champsChanges(base, local);
  const { aEcrire, conflits } = resoudre(
    base,
    choisir(local, ici),
    serveur,
  );
  const fiche = { ...serveur, ...aEcrire } as Donnees;
  for (const k of conflits) fiche[k] = local[k];
  return { fiche: fiche as T, conflits: conflits as (keyof T & string)[] };
}

/** Champs calculés à partir d'autres : pas écrits si leur source est en conflit. */
const DEPENDANTS: Record<string, readonly string[]> = {
  totalHT: ["lignes", "tauxTVA"],
  totalTTC: ["lignes", "tauxTVA"],
  status: ["rdv"],
};

export function sansDependants(data: Donnees, conflits: readonly string[]): Donnees {
  return Object.fromEntries(
    Object.entries(data).filter(
      ([k]) => !(DEPENDANTS[k] ?? []).some((src) => conflits.includes(src)),
    ),
  );
}

/**
 * Totaux d'un document tels qu'ils seront sur le serveur après l'écriture (lignes et taux
 * fusionnés) : recalculés dans la transaction, jamais un total à l'ancien taux avec le
 * nouveau taux. Vide si le document n'a pas de lignes ou de taux lisibles.
 */
export function totauxApres(
  serveur: Donnees,
  ecrit: Donnees,
): { totalHT: number; totalTTC: number } | Record<string, never> {
  const fin = { ...serveur, ...ecrit };
  if (!Array.isArray(fin.lignes) || typeof fin.tauxTVA !== "number") return {};
  const { totalHT, totalTTC } = computeTotals(
    fin.lignes as { quantite: number; prixUnitaireHT: number }[],
    fin.tauxTVA,
  );
  return { totalHT, totalTTC };
}

/** Noms des champs pour les messages. */
const LIBELLES: Record<string, string> = {
  dateIntervention: "date d'intervention",
  constat: "constat",
  travauxRealises: "travaux réalisés",
  lignes: "lignes / codes BPU",
  defautsConstates: "défauts constatés",
  etatIntervention: "état de l'intervention",
  resteAFaire: "reste à faire",
  mesures: "mesures",
  bpuId: "BPU",
  signature: "signature",
  intervenant: "intervenant",
  avisLocataire: "avis du locataire",
  postes: "postes",
  batiment: "bâtiment",
  logement: "logement",
  objet: "objet",
  rdv: "rendez-vous",
  assignedTo: "techniciens",
  status: "statut",
  signataire: "signataire",
  sigNom: "nom du signataire",
  sigQualite: "qualité du signataire",
  sigTel: "téléphone du signataire",
  sigMail: "e-mail du signataire",
  avisNote: "note du locataire",
  avisTexte: "avis du locataire",
};

export function libelles(champs: readonly string[]): string {
  return [...new Set(champs.map((k) => LIBELLES[k] ?? k))].join(", ");
}

/** Texte simplifié (sans accents, minuscules) : « CDC Habitat » → « cdc-habitat ». */
const net = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/**
 * N° de bon dans l'id : lettres et chiffres inchangés (les id des bons déjà créés avec un
 * n° simple ne changent pas), espaces → « - », toute autre ponctuation codée (« / » → « _2f »,
 * « - » → « _2d ») : « 12/345 » et « 12-345 » restent deux bons différents.
 */
const netNumero = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, (c) => `_${c.charCodeAt(0).toString(16)}`)
    .replace(/ /g, "-")
    .slice(0, 60);

/**
 * Id d'un bon à partir du bailleur et du n° de BT : le même bon créé deux fois (deux
 * téléphones, ou hors ligne) donne la même fiche au lieu d'un doublon.
 */
export function idDuBon(bailleur: string, numeroBon: string): string {
  return `bt-${net(bailleur) || "x"}-${netNumero(numeroBon) || "x"}`;
}

/**
 * Id donné par les versions d'avant (ponctuation remplacée par « - ») : encore vérifié
 * pour ne pas recréer un bon déjà saisi avec un n° ponctué.
 */
export function idDuBonAncien(bailleur: string, numeroBon: string): string {
  return `bt-${net(bailleur) || "x"}-${net(numeroBon) || "x"}`;
}
