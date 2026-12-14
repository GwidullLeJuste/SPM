/**
 * Placement des rendez-vous d'une journée sur une grille horaire :
 * position en minutes depuis le début de la grille, et colonnes côte à côte
 * quand des rendez-vous se chevauchent.
 */

export type Creneau = { id: string; start: number; end: number };
export type Place = {
  id: string;
  debutMin: number;
  dureeMin: number;
  colonne: number;
  colonnes: number;
};

/** Heures affichées par défaut (élargies si un rendez-vous déborde). */
export const HEURE_DEBUT = 6;
export const HEURE_FIN = 22;

const minutesDuJour = (ms: number, jour0: number) => (ms - jour0) / 60_000;

/** Plage d'heures [début, fin[ à afficher pour ces créneaux. */
export function plageHeures(
  creneaux: readonly Creneau[],
  jour0: number,
): { debut: number; fin: number } {
  let debut = HEURE_DEBUT;
  let fin = HEURE_FIN;
  for (const c of creneaux) {
    debut = Math.min(
      debut,
      Math.max(0, Math.floor(minutesDuJour(c.start, jour0) / 60)),
    );
    fin = Math.max(
      fin,
      Math.min(
        24,
        Math.ceil(minutesDuJour(Math.max(c.end, c.start + 1), jour0) / 60),
      ),
    );
  }
  return { debut, fin };
}

/**
 * Place les créneaux : chaque groupe de rendez-vous qui se chevauchent partage la largeur
 * en colonnes (le premier libre à gauche). `heureDebut` = première heure de la grille.
 */
export function placer(
  creneaux: readonly Creneau[],
  jour0: number,
  heureDebut: number,
  dureeMin = 30,
): Place[] {
  const tries = [...creneaux].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  );
  const out: Place[] = [];
  let groupe: { place: Place; fin: number }[] = [];
  let finGroupe = -Infinity;
  const fermer = () => {
    const n = Math.max(0, ...groupe.map((g) => g.place.colonne)) + 1;
    for (const g of groupe) out.push({ ...g.place, colonnes: n });
    groupe = [];
  };
  for (const c of tries) {
    const debut = minutesDuJour(c.start, jour0) - heureDebut * 60;
    const fin = Math.max(
      minutesDuJour(c.end, jour0) - heureDebut * 60,
      debut + dureeMin,
    );
    if (debut >= finGroupe) fermer();
    // première colonne dont le dernier rendez-vous est terminé
    let colonne = 0;
    while (groupe.some((g) => g.place.colonne === colonne && g.fin > debut))
      colonne++;
    groupe.push({
      place: {
        id: c.id,
        debutMin: debut,
        dureeMin: fin - debut,
        colonne,
        colonnes: 1,
      },
      fin,
    });
    finGroupe = Math.max(finGroupe, fin);
  }
  fermer();
  return out;
}

/** Heures entre lesquelles la journée s'ouvre quand rien ne force une autre heure. */
export const OUVERTURE_MIN = 7 * 60;
export const OUVERTURE_MAX = 18 * 60;

/**
 * Heure (en minutes depuis minuit) où la journée s'ouvre à l'écran : `marge` minutes avant
 * le plus tôt entre le premier rendez-vous et maintenant (seulement aujourd'hui), ramenée
 * entre 7 h et 18 h. Un rendez-vous avant 7 h reste visible (avec sa marge au-dessus).
 * Un rendez-vous commencé la veille compte comme minuit.
 */
export function minuteOuverture(
  creneaux: readonly Creneau[],
  jour0: number,
  maintenant: number | null,
  marge = 0,
): number {
  const premier = creneaux.length
    ? Math.max(
        0,
        Math.min(...creneaux.map((c) => minutesDuJour(c.start, jour0))),
      )
    : null;
  const ici = maintenant === null ? null : minutesDuJour(maintenant, jour0);
  const candidats = [
    premier,
    ici !== null && ici >= 0 && ici < 24 * 60 ? ici : null,
  ]
    .filter((m): m is number => m !== null)
    .map((m) => m - marge);
  const plusTot = candidats.length ? Math.min(...candidats) : OUVERTURE_MIN;
  const borne = Math.min(OUVERTURE_MAX, Math.max(OUVERTURE_MIN, plusTot));
  return premier !== null
    ? Math.max(0, Math.min(borne, premier - marge))
    : borne;
}

/** Rendez-vous qui ne tiennent plus côte à côte : regroupés dans un bloc « +N ». */
export type Paquet = {
  ids: string[];
  debutMin: number;
  dureeMin: number;
  colonne: number;
  colonnes: number;
};

/**
 * Limite le nombre de colonnes côte à côte (petit écran : chaque bloc doit rester lisible).
 * Les colonnes en trop sont réunies dans la dernière : un rendez-vous seul y est affiché
 * normalement, plusieurs qui se chevauchent deviennent un paquet « +N ».
 */
export function limiterColonnes(
  places: readonly Place[],
  maxColonnes: number,
): { places: Place[]; paquets: Paquet[] } {
  const max = Math.max(1, Math.floor(maxColonnes));
  const visibles: Place[] = [];
  const debordants: Place[] = [];
  for (const p of places) {
    if (p.colonnes <= max) visibles.push(p);
    else if (p.colonne < max - 1) visibles.push({ ...p, colonnes: max });
    else debordants.push(p);
  }
  // Débordants qui se chevauchent : un même paquet
  const tries = [...debordants].sort((a, b) => a.debutMin - b.debutMin);
  const groupes: Place[][] = [];
  let finGroupe = -Infinity;
  for (const p of tries) {
    const finP = p.debutMin + p.dureeMin;
    if (p.debutMin >= finGroupe) {
      groupes.push([p]);
      finGroupe = finP;
    } else {
      groupes[groupes.length - 1].push(p);
      finGroupe = Math.max(finGroupe, finP);
    }
  }
  const paquets: Paquet[] = [];
  for (const g of groupes) {
    if (g.length === 1) {
      visibles.push({ ...g[0], colonne: max - 1, colonnes: max });
      continue;
    }
    const debut = Math.min(...g.map((p) => p.debutMin));
    const fin = Math.max(...g.map((p) => p.debutMin + p.dureeMin));
    paquets.push({
      ids: g.map((p) => p.id),
      debutMin: debut,
      dureeMin: fin - debut,
      colonne: max - 1,
      colonnes: max,
    });
  }
  return { places: visibles, paquets };
}
