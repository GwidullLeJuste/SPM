import {
  ETAT_INITIAL,
  cleCompte,
  creerRegistre,
  type Demarrer,
  type MajEtat,
} from "./abonnements-partages";

/** Faux abonnement : compte les ouvertures / fermetures, garde la fonction de mise à jour. */
function fauxAbonnement<T>() {
  const f = {
    ouvertures: 0,
    fermetures: 0,
    maj: null as MajEtat<T> | null,
    demarrer: ((maj: MajEtat<T>) => {
      f.ouvertures++;
      f.maj = maj;
      return () => {
        f.fermetures++;
      };
    }) as Demarrer<T>,
  };
  return f;
}

const A = `${cleCompte({ uid: "a" }, "admin")}#users|tous`;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("abonnements partagés", () => {
  it("deux abonnés à la même clé : un seul abonnement, un seul état", () => {
    const r = creerRegistre(1000);
    const f = fauxAbonnement<number[]>();
    const vu1 = jest.fn();
    const vu2 = jest.fn();
    r.ecouter(A, f.demarrer, vu1);
    r.ecouter(A, f.demarrer, vu2);
    expect(f.ouvertures).toBe(1);
    expect(r.lire(A)).toBe(ETAT_INITIAL);

    f.maj!({ data: [1, 2], loading: false, error: null });
    expect(vu1).toHaveBeenCalledTimes(1);
    expect(vu2).toHaveBeenCalledTimes(1);
    const etat = r.lire<number[]>(A);
    expect(etat).toEqual({ data: [1, 2], loading: false, error: null, herite: false });
    // même objet tant que rien ne change (useSyncExternalStore)
    expect(r.lire(A)).toBe(etat);
  });

  it("le dernier qui part ferme l'abonnement après le délai", () => {
    const r = creerRegistre(1000);
    const f = fauxAbonnement<number>();
    const off1 = r.ecouter(A, f.demarrer, () => {});
    const off2 = r.ecouter(A, f.demarrer, () => {});
    off1();
    off1(); // deux fois : sans effet
    jest.advanceTimersByTime(5000);
    expect(f.fermetures).toBe(0);
    off2();
    jest.advanceTimersByTime(999);
    expect(f.fermetures).toBe(0);
    jest.advanceTimersByTime(1);
    expect(f.fermetures).toBe(1);
    expect(r.taille()).toBe(0);
    expect(r.lire(A)).toBe(ETAT_INITIAL);
  });

  it("revenir pendant le délai garde l'abonnement et ses données", () => {
    const r = creerRegistre(1000);
    const f = fauxAbonnement<number>();
    r.ecouter(A, f.demarrer, () => {})();
    f.maj!({ data: 3, loading: false, error: null });
    jest.advanceTimersByTime(500);
    const off = r.ecouter(A, f.demarrer, () => {});
    jest.advanceTimersByTime(5000);
    expect(f.ouvertures).toBe(1);
    expect(f.fermetures).toBe(0);
    expect(r.lire<number>(A).data).toBe(3);
    off();
    jest.advanceTimersByTime(1000);
    expect(f.fermetures).toBe(1);
  });

  it("clés différentes : abonnements séparés", () => {
    const r = creerRegistre(1000);
    const f1 = fauxAbonnement<string>();
    const f2 = fauxAbonnement<string>();
    const B = `${cleCompte({ uid: "a" }, "admin")}#reports|devis|`;
    r.ecouter(A, f1.demarrer, () => {});
    r.ecouter(B, f2.demarrer, () => {});
    expect(f1.ouvertures).toBe(1);
    expect(f2.ouvertures).toBe(1);
    f1.maj!({ data: "a", loading: false, error: null });
    expect(r.lire<string>(B)).toBe(ETAT_INITIAL);
  });

  it("une erreur arrive aux deux abonnés ; une mise à jour par fonction garde « hérité »", () => {
    const r = creerRegistre(1000);
    const f = fauxAbonnement<number>();
    const vu1 = jest.fn();
    const vu2 = jest.fn();
    r.ecouter(A, f.demarrer, vu1);
    r.ecouter(A, f.demarrer, vu2);
    const erreur = new Error("permission-denied");
    f.maj!((s) => ({ data: s.data, loading: false, error: erreur }));
    expect(vu1).toHaveBeenCalledTimes(1);
    expect(vu2).toHaveBeenCalledTimes(1);
    expect(r.lire(A)).toEqual({
      data: undefined,
      loading: false,
      error: erreur,
      herite: true,
    });
  });

  it("autre compte : clé différente, et fermé tout de suite après le changement", () => {
    const r = creerRegistre(1000);
    const compteA = cleCompte({ uid: "a" }, "admin");
    const compteB = cleCompte({ uid: "b" }, "ouvrier");
    expect(compteA).not.toBe(compteB);
    expect(cleCompte({ uid: "a", droitsSecretaire: true }, "ouvrier")).not.toBe(
      cleCompte({ uid: "a" }, "ouvrier"),
    );
    const fA = fauxAbonnement<number>();
    const fA2 = fauxAbonnement<number>();
    r.changerCompte(compteA);
    const offA = r.ecouter(`${compteA}#users|tous`, fA.demarrer, () => {});
    const offA2 = r.ecouter(`${compteA}#contacts|tous`, fA2.demarrer, () => {});
    offA(); // en attente du délai
    r.changerCompte(compteB); // déconnexion / autre compte
    expect(fA.fermetures).toBe(1);
    offA2(); // encore suivi au changement : fermé dès qu'on le lâche
    expect(fA2.fermetures).toBe(1);
    expect(r.taille()).toBe(0);
  });

  it("fermerInutilises ferme ce que plus personne ne suit, et ignore les mises à jour après", () => {
    const r = creerRegistre(1000);
    const f = fauxAbonnement<number>();
    const g = fauxAbonnement<number>();
    r.ecouter(A, f.demarrer, () => {})();
    const B = `${cleCompte({ uid: "a" }, "admin")}#bpu|tous`;
    r.ecouter(B, g.demarrer, () => {});
    r.fermerInutilises();
    expect(f.fermetures).toBe(1);
    expect(g.fermetures).toBe(0);
    f.maj!({ data: 1, loading: false, error: null });
    expect(r.lire(A)).toBe(ETAT_INITIAL);
  });
});
