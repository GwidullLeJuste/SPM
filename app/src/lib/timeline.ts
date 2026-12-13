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
