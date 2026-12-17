/**
 * État des sauvegardes (calcul pur, testé) : à partir de ce que Google répond, une ligne par
 * copie avec une couleur et une phrase courte. Les lectures sont dans index.ts.
 *
 * `undefined` = la lecture a échoué (couleur grise) ; `null` = rien trouvé (jamais fait).
 */
import type { CouleurSauvegarde, EtatSauvegardes, LigneSauvegarde } from '../partage/models';

const HEURE = 3600_000;
const JOUR = 24 * HEURE;
/** Une copie de nuit est « à jour » si elle a moins de 36 h, « en retard » jusqu'à 72 h. */
const A_JOUR = 36 * HEURE;
const EN_RETARD = 72 * HEURE;

export interface EtatBrut {
  /** Dernière sauvegarde de la base (ms) */
  derniereSauvegardeBase?: number | null;
  /** Retour à la minute près activé */
  pitr?: boolean;
  /** Durée de la corbeille des fichiers, en jours */
  corbeilleJours?: number | null;
  /** Dernier export complet dans le bucket de secours (ms) */
  dernierExportSecours?: number | null;
  /** Dernière copie des fichiers vers le bucket de secours */
  copieFichiersSecours?: { fin: number | null; statut: string } | null;
  /** Dernier compte rendu de la copie sur l'ordinateur du bureau */
  copieBureau?: {
    fin: number;
    etat: 'ok' | 'partiel' | 'echec';
    destinations: { etat: string; message?: string }[];
  } | null;
  /** Dernier essai de restauration */
  essai?: { date: number; resultat: 'ok' | 'echec' } | null;
}

const ORDRE: CouleurSauvegarde[] = ['vert', 'gris', 'orange', 'rouge'];

export function depuis(ms: number, maintenant: number): string {
  const ecart = Math.max(0, maintenant - ms);
  if (ecart < HEURE) return "Il y a moins d'une heure";
  if (ecart < 48 * HEURE) return `Il y a ${Math.floor(ecart / HEURE)} h`;
  return `Il y a ${Math.floor(ecart / JOUR)} jours`;
}

function fraicheur(ms: number, maintenant: number): CouleurSauvegarde {
  const ecart = maintenant - ms;
  if (ecart <= A_JOUR) return 'vert';
  if (ecart <= EN_RETARD) return 'orange';
  return 'rouge';
}

const ILLISIBLE = { le: null, couleur: 'gris', detail: 'Impossible à lire pour le moment' } as const;

function copieDeNuit(
  base: Pick<LigneSauvegarde, 'cle' | 'titre' | 'lieu'>,
  ms: number | null | undefined,
  maintenant: number,
): LigneSauvegarde {
  if (ms === undefined) return { ...base, ...ILLISIBLE };
  if (ms === null) return { ...base, le: null, couleur: 'rouge', detail: 'Aucune copie trouvée' };
  return { ...base, le: ms, couleur: fraicheur(ms, maintenant), detail: depuis(ms, maintenant) };
}

export function evaluerSauvegardes(brut: EtatBrut, maintenant: number): EtatSauvegardes {
  const lignes: LigneSauvegarde[] = [];

  lignes.push(
    copieDeNuit(
      { cle: 'base_nuit', titre: 'Base de données, chaque nuit', lieu: 'Google, Belgique' },
      brut.derniereSauvegardeBase,
      maintenant,
    ),
  );

  const minute = { cle: 'base_minute', titre: 'Retour en arrière à la minute (7 jours)', lieu: 'Google, Belgique' } as const;
  lignes.push(
    brut.pitr === undefined
      ? { ...minute, ...ILLISIBLE }
      : brut.pitr
        ? { ...minute, le: null, couleur: 'vert', detail: 'Activé' }
        : { ...minute, le: null, couleur: 'rouge', detail: 'Désactivé' },
  );

  const corbeille = { cle: 'fichiers_corbeille', titre: 'Photos et PDF effacés récupérables', lieu: 'Google, Belgique' } as const;
  const jours = brut.corbeilleJours;
  lignes.push(
    jours === undefined
      ? { ...corbeille, ...ILLISIBLE }
      : { ...corbeille, le: null, couleur: (jours ?? 0) >= 30 ? 'vert' : 'orange', detail: jours ? `${jours} jours` : 'Désactivé' },
  );

  lignes.push(
    copieDeNuit(
      { cle: 'secours_base', titre: 'Copie de secours de la base', lieu: 'Google, Pays-Bas' },
      brut.dernierExportSecours,
      maintenant,
    ),
  );

  const secoursFichiers = { cle: 'secours_fichiers', titre: 'Copie de secours des photos et PDF', lieu: 'Google, Pays-Bas' } as const;
  const sf = brut.copieFichiersSecours;
  if (sf === undefined) lignes.push({ ...secoursFichiers, ...ILLISIBLE });
  else if (sf === null || sf.fin === null) lignes.push({ ...secoursFichiers, le: null, couleur: 'rouge', detail: 'Aucune copie trouvée' });
  else if (sf.statut === 'FAILED' || sf.statut === 'ABORTED') {
    lignes.push({ ...secoursFichiers, le: sf.fin, couleur: 'rouge', detail: 'La dernière copie a échoué' });
  } else lignes.push(copieDeNuit(secoursFichiers, sf.fin, maintenant));

  const bureau = { cle: 'bureau', titre: 'Copie chiffrée au bureau', lieu: 'Ordinateur du bureau + disque externe' } as const;
  const cb = brut.copieBureau;
  if (cb === undefined) lignes.push({ ...bureau, ...ILLISIBLE });
  else if (cb === null) lignes.push({ ...bureau, le: null, couleur: 'orange', detail: 'Pas encore en place' });
  else {
    const ligne = copieDeNuit(bureau, cb.fin, maintenant);
    const absente = cb.destinations.some((d) => d.etat === 'absente');
    if (cb.etat === 'echec') {
      ligne.couleur = 'rouge';
      ligne.detail = `${ligne.detail} · échec`;
    } else if (cb.etat === 'partiel') {
      if (ligne.couleur === 'vert') ligne.couleur = 'orange';
      ligne.detail = `${ligne.detail} · ${absente ? 'disque externe non branché' : 'copie incomplète'}`;
    }
    lignes.push(ligne);
  }

  const essai = { cle: 'essai', titre: 'Essai de restauration (chaque mois)', lieu: 'Fait par le technicien' } as const;
  const es = brut.essai;
  if (es === undefined) lignes.push({ ...essai, ...ILLISIBLE });
  else if (es === null) lignes.push({ ...essai, le: null, couleur: 'orange', detail: 'Jamais fait' });
  else {
    const age = maintenant - es.date;
    const couleur: CouleurSauvegarde =
      es.resultat === 'echec' ? 'rouge' : age <= 35 * JOUR ? 'vert' : age <= 60 * JOUR ? 'orange' : 'rouge';
    lignes.push({
      ...essai,
      le: es.date,
      couleur,
      detail: es.resultat === 'echec' ? 'Le dernier essai a échoué' : depuis(es.date, maintenant),
    });
  }

  const global = lignes.reduce<CouleurSauvegarde>(
    (pire, l) => (ORDRE.indexOf(l.couleur) > ORDRE.indexOf(pire) ? l.couleur : pire),
    'vert',
  );
  return { verifieLe: maintenant, global, lignes };
}

/** Le plus récent des comptes rendus, d'après leur nom horodaté (AAAAMMJJTHHMMSSZ.json). */
export function plusRecent(noms: string[]): string | null {
  return [...noms].filter((n) => n.endsWith('.json')).sort().at(-1) ?? null;
}
