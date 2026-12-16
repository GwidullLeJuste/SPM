/**
 * Choix de l'intervention d'une commande : recherche (n° de bon, locataire, résidence,
 * date), suggestions de la même résidence que le document, groupes par jour.
 */
import { normalizeSearch } from "@/lib/annuaire";
import type { PlanningLien } from "@/types/models";

/** Suggestions en tête de liste */
export const MAX_SUGGESTIONS = 3;

/** Texte où l'on cherche : libellé (date, n° de bon, résidence) et référence (locataire) */
const texteLien = (l: PlanningLien) =>
  // « BT 2026 143669 » se trouve aussi en tapant « 143669 » ou « 2026143669 »
  normalizeSearch(l.libelle, l.reference, l.libelle.replace(/\s+/g, ""));

/** Interventions dont le texte contient tous les mots tapés, dans l'ordre reçu. */
export function chercherLiens(
  liens: readonly PlanningLien[],
  recherche: string,
): PlanningLien[] {
  const mots = normalizeSearch(recherche).split(/\s+/).filter(Boolean);
  if (!mots.length) return [...liens];
  return liens.filter((l) => {
    const t = texteLien(l);
    return mots.every((m) => t.includes(m));
  });
}

const memeLien = (a: PlanningLien, b: PlanningLien) =>
  a.type === b.type && a.id === b.id;

/**
 * Suggestions en tête : l'intervention déjà choisie, puis celles de la même résidence
 * que le document (prochaines d'abord).
 */
export function suggestionsResidence(
  liens: readonly PlanningLien[],
  residence: string | undefined,
  choisi?: PlanningLien | null,
): PlanningLien[] {
  const r = normalizeSearch(residence).trim();
  const memeResidence = r
    ? liens.filter(
        (l) => !(choisi && memeLien(l, choisi)) && texteLien(l).includes(r),
      )
    : [];
  return [...(choisi ? [choisi] : []), ...memeResidence].slice(
    0,
    MAX_SUGGESTIONS,
  );
}

/** « lun. 14/12 14:30 · BT 1 · R » → « 14:30 · BT 1 · R » (la date est dans le titre du groupe) */
export function sansDate(libelle: string): string {
  return libelle.replace(/^\S+\s\d{2}\/\d{2}\s/, "");
}

/**
 * Petite ligne sous le titre : sans la date quand elle est dans le titre du groupe,
 * sans la résidence quand le titre la donne déjà.
 * « lun. 14/12 14:30 · BT 1 · Azur » (titre « M. X · Azur ») → « 14:30 · BT 1 »
 */
export function sousTitre(l: PlanningLien, avecDate: boolean): string {
  const parts = (avecDate ? l.libelle : sansDate(l.libelle)).split(" · ");
  const ref = normalizeSearch(l.reference);
  return parts
    .filter((p, i) => i === 0 || !ref || !ref.includes(normalizeSearch(p)))
    .join(" · ");
}

const JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});
const debutJour = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Titre du groupe d'un jour : « Aujourd'hui · mer. 16/12 », « Demain · jeu. 17/12 », « ven. 18/12 » */
export function titreJour(start: number, now: number): string {
  const j = Math.round((debutJour(start) - debutJour(now)) / 86_400_000);
  const date = JOUR.format(start);
  const nom =
    j === 0 ? "Aujourd'hui" : j === 1 ? "Demain" : j === -1 ? "Hier" : null;
  return nom ? `${nom} · ${date}` : date;
}

export type GroupeRdv = { titre: string; liens: PlanningLien[] };

/** Groupes par jour, dans l'ordre reçu ; les bons sans rendez-vous à part. */
export function grouperParJour(
  liens: readonly PlanningLien[],
  now: number,
): GroupeRdv[] {
  const groupes: GroupeRdv[] = [];
  const parTitre = new Map<string, GroupeRdv>();
  for (const l of liens) {
    const titre = l.start ? titreJour(l.start, now) : "Pas encore planifié";
    let g = parTitre.get(titre);
    if (!g) {
      g = { titre, liens: [] };
      parTitre.set(titre, g);
      groupes.push(g);
    }
    g.liens.push(l);
  }
  return groupes;
}
