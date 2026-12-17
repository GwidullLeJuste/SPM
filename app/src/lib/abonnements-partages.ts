/**
 * Abonnements partagés : les écrans montés en même temps qui suivent la même requête
 * (même clé) partagent un seul abonnement et un seul état. Compteur de références : le
 * dernier qui part ferme l'abonnement, après un court délai (changer d'onglet ne rouvre
 * rien), sauf si le compte a changé (fermé tout de suite).
 *
 * Clé : « <compte>#<requête> » ; `<compte>` (voir `cleCompte`) contient l'utilisateur, son
 * rôle et ses droits : un autre compte n'a jamais la même clé, donc jamais les mêmes données.
 */

export type EtatAbonnement<T> = {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  /** `data` n'a pas encore été donnée par cet abonnement (le composant garde les siennes) */
  herite: boolean;
};

type Etat<T> = Omit<EtatAbonnement<T>, "herite">;

/** Mise à jour de l'état partagé : valeur, ou fonction de l'état d'avant (comme setState). */
export type MajEtat<T> = (maj: Etat<T> | ((s: Etat<T>) => Etat<T>)) => void;

/** Ouvre l'abonnement ; renvoie de quoi le fermer. */
export type Demarrer<T> = (maj: MajEtat<T>) => () => void;

export const ETAT_INITIAL: EtatAbonnement<never> = Object.freeze({
  data: undefined,
  loading: true,
  error: null,
  herite: true,
});

/** Partie « compte » des clés : uid, rôle, droits de secrétaire. */
export function cleCompte(
  user: { uid: string; droitsSecretaire?: boolean } | null | undefined,
  role: string | null | undefined,
): string {
  return `${user?.uid ?? ""}|${role ?? ""}|${user?.droitsSecretaire ? 1 : 0}`;
}

const compteDe = (cle: string) => cle.slice(0, cle.indexOf("#"));

type Entree = {
  etat: EtatAbonnement<unknown>;
  ecouteurs: Set<() => void>;
  refs: number;
  arreter: (() => void) | null;
  minuterie: ReturnType<typeof setTimeout> | null;
};

export function creerRegistre(delaiFermeture = 5000) {
  const entrees = new Map<string, Entree>();
  let compteActuel: string | null = null;

  function fermer(cle: string, e: Entree) {
    if (e.minuterie) clearTimeout(e.minuterie);
    e.minuterie = null;
    if (entrees.get(cle) === e) entrees.delete(cle);
    const arreter = e.arreter;
    e.arreter = null;
    arreter?.();
  }

  function fermerInutilises(garder?: (cle: string) => boolean) {
    for (const [cle, e] of [...entrees])
      if (e.refs === 0 && !garder?.(cle)) fermer(cle, e);
  }

  return {
    /** État partagé de la clé (ETAT_INITIAL si personne ne la suit). Même objet tant qu'il ne change pas. */
    lire<T>(cle: string): EtatAbonnement<T> {
      return (entrees.get(cle)?.etat ?? ETAT_INITIAL) as EtatAbonnement<T>;
    },

    /**
     * Suit la clé : ouvre l'abonnement (`demarrer`) si personne ne la suivait.
     * Renvoie la fonction pour arrêter de suivre.
     */
    ecouter<T>(
      cle: string,
      demarrer: Demarrer<T>,
      ecouteur: () => void,
    ): () => void {
      let e = entrees.get(cle);
      const nouvelle = !e;
      if (!e) {
        e = {
          etat: ETAT_INITIAL,
          ecouteurs: new Set(),
          refs: 0,
          arreter: null,
          minuterie: null,
        };
        entrees.set(cle, e);
      }
      const entree = e;
      if (entree.minuterie) {
        clearTimeout(entree.minuterie);
        entree.minuterie = null;
      }
      entree.refs++;
      entree.ecouteurs.add(ecouteur);
      if (nouvelle) {
        const maj: MajEtat<T> = (m) => {
          if (entrees.get(cle) !== entree) return; // fermé entre-temps
          const avant = entree.etat as EtatAbonnement<T>;
          entree.etat =
            typeof m === "function"
              ? { ...m(avant), herite: avant.herite }
              : { ...m, herite: false };
          for (const f of [...entree.ecouteurs]) f();
        };
        const arreter = demarrer(maj);
        if (entrees.get(cle) === entree) entree.arreter = arreter;
        else arreter();
      }
      let fini = false;
      return () => {
        if (fini) return;
        fini = true;
        entree.ecouteurs.delete(ecouteur);
        if (--entree.refs > 0) return;
        if (compteActuel !== null && compteDe(cle) !== compteActuel)
          fermer(cle, entree);
        else
          entree.minuterie = setTimeout(
            () => fermer(cle, entree),
            delaiFermeture,
          );
      };
    },

    /** Compte connecté : ferme tout de suite ce que plus personne ne suit d'un autre compte. */
    changerCompte(compte: string) {
      compteActuel = compte;
      fermerInutilises((cle) => compteDe(cle) === compte);
    },

    /** Ferme tout de suite ce que plus personne ne suit (déconnexion). */
    fermerInutilises: () => fermerInutilises(),

    /** Nombre d'abonnements ouverts (tests). */
    taille: () => entrees.size,
  };
}

/** Registre de l'application. */
export const abonnementsPartages = creerRegistre();
