/**
 * Affichage : toujours le style iOS (comme les applis Apple), avec ou sans la couche
 * « verre » (surfaces translucides, Liquid Glass sur iOS 26), mode clair ou sombre
 * (défaut : sombre) et couleurs (défaut : marine).
 * Lié au compte (fiche utilisateur, champ `affichage`) pour être le même sur téléphone et
 * ordinateur ; gardé aussi sur l'appareil (AsyncStorage) pour s'afficher dès l'ouverture.
 * Le lien avec le compte est fait par <AffichageDuCompte />, placé sous l'AuthProvider.
 *
 *   const { verre, setVerre } = useAppStyle();
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FOND_IDS, type FondId } from "@/constants/theme";
import { appliquerApparence, type Apparence } from "@/lib/apparence";
import type { AffichageCompte } from "@/types/models";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

// « -2 » (19/12) : le défaut passe à « sans verre » ; l'ancien choix enregistré sur
// l'appareil (souvent le défaut d'avant, verre) n'est plus relu
const APP_STYLE_STORAGE_KEY = "spm-style-2";
const FOND_STORAGE_KEY = "spm-fond";
const APPARENCE_STORAGE_KEY = "spm-apparence";

type Affichage = { verre: boolean; fond: FondId; apparence: Apparence };

type AppStyleContextValue = {
  /** Couche verre par-dessus le style iOS (défaut : non, style iOS plein) */
  verre: boolean;
  setVerre: (verre: boolean) => void;
  /** Couleur de fond choisie (défaut : marine) */
  fond: FondId;
  setFond: (fond: FondId) => void;
  /** Mode sombre (défaut) ou clair */
  apparence: Apparence;
  setApparence: (apparence: Apparence) => void;
  /** true une fois la préférence relue depuis l'appareil */
  ready: boolean;
  /** Applique l'apparence enregistrée sur le compte (sans la renvoyer au compte) */
  appliquerCompte: (a: AffichageCompte) => void;
  /** Où enregistrer chaque changement fait par la personne (son compte), ou null */
  brancherCompte: (f: ((a: Affichage) => void) | null) => void;
};

const AppStyleContext = createContext<AppStyleContextValue>({
  verre: false,
  setVerre: () => {},
  fond: "marine",
  setFond: () => {},
  apparence: "sombre",
  setApparence: () => {},
  ready: false,
  appliquerCompte: () => {},
  brancherCompte: () => {},
});

const enregistrerLocal = (a: Affichage) => {
  AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, a.verre ? "verre" : "ios").catch(
    () => {},
  );
  AsyncStorage.setItem(FOND_STORAGE_KEY, a.fond).catch(() => {});
  AsyncStorage.setItem(APPARENCE_STORAGE_KEY, a.apparence).catch(() => {});
};

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [verre, setVerreState] = useState(false);
  const [fond, setFondState] = useState<FondId>("marine");
  const [apparence, setApparenceState] = useState<Apparence>("sombre");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AsyncStorage.getItem(APP_STYLE_STORAGE_KEY),
      AsyncStorage.getItem(FOND_STORAGE_KEY),
      AsyncStorage.getItem(APPARENCE_STORAGE_KEY),
    ])
      .then(([stored, storedFond, storedApparence]) => {
        if (cancelled) return;
        setVerreState(stored === "verre");
        if (FOND_IDS.includes(storedFond as FondId))
          setFondState(storedFond as FondId);
        if (storedApparence === "clair") {
          setApparenceState("clair");
          appliquerApparence("clair");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const actuel = useRef<Affichage>({ verre, fond, apparence });
  useEffect(() => {
    actuel.current = { verre, fond, apparence };
  }, [verre, fond, apparence]);
  const compte = useRef<((a: Affichage) => void) | null>(null);

  const appliquer = useCallback((a: Affichage) => {
    setVerreState(a.verre);
    setFondState(a.fond);
    setApparenceState(a.apparence);
    appliquerApparence(a.apparence);
    enregistrerLocal(a);
  }, []);

  const changer = useCallback(
    (a: Affichage) => {
      appliquer(a);
      compte.current?.(a);
    },
    [appliquer],
  );

  const setVerre = useCallback(
    (next: boolean) => changer({ ...actuel.current, verre: next }),
    [changer],
  );
  const setFond = useCallback(
    (next: FondId) => changer({ ...actuel.current, fond: next }),
    [changer],
  );
  const setApparence = useCallback(
    (next: Apparence) => changer({ ...actuel.current, apparence: next }),
    [changer],
  );

  const appliquerCompte = useCallback(
    (a: AffichageCompte) =>
      appliquer({
        verre: !!a.verre,
        fond: FOND_IDS.includes(a.fond as FondId)
          ? (a.fond as FondId)
          : "marine",
        // Comptes enregistrés avant le choix clair/sombre : on garde celui de l'appareil
        apparence:
          a.apparence === "clair" || a.apparence === "sombre"
            ? a.apparence
            : actuel.current.apparence,
      }),
    [appliquer],
  );
  const brancherCompte = useCallback((f: ((a: Affichage) => void) | null) => {
    compte.current = f;
  }, []);

  const value = useMemo(
    () => ({
      verre,
      setVerre,
      fond,
      setFond,
      apparence,
      setApparence,
      ready,
      appliquerCompte,
      brancherCompte,
    }),
    [
      verre,
      setVerre,
      fond,
      setFond,
      apparence,
      setApparence,
      ready,
      appliquerCompte,
      brancherCompte,
    ],
  );
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}

/**
 * Relie l'apparence au compte connecté : applique celle du compte à la connexion (ou, la
 * première fois, enregistre sur le compte celle de cet appareil), puis enregistre chaque
 * changement sur le compte.
 */
export function AffichageDuCompte({
  uid,
  affichage,
  enregistrer,
}: {
  uid: string | null;
  affichage: AffichageCompte | undefined;
  enregistrer: (uid: string, a: AffichageCompte) => Promise<void>;
}) {
  const { ready, verre, fond, apparence, appliquerCompte, brancherCompte } =
    useAppStyle();
  const surAppareil = useRef<Affichage>({ verre, fond, apparence });
  useEffect(() => {
    surAppareil.current = { verre, fond, apparence };
  }, [verre, fond, apparence]);
  const verreCompte = affichage?.verre;
  const fondCompte = affichage?.fond;
  const apparenceCompte = affichage?.apparence;
  useEffect(() => {
    if (!uid || !ready) return;
    if (verreCompte === undefined || fondCompte === undefined)
      void enregistrer(uid, surAppareil.current).catch(() => {});
    else if (apparenceCompte === undefined) {
      // Compte enregistré avant le choix clair/sombre : on le complète
      appliquerCompte({ verre: verreCompte, fond: fondCompte });
      void enregistrer(uid, {
        verre: verreCompte,
        fond: fondCompte,
        apparence: surAppareil.current.apparence,
      }).catch(() => {});
    } else
      appliquerCompte({
        verre: verreCompte,
        fond: fondCompte,
        apparence: apparenceCompte,
      });
  }, [
    uid,
    ready,
    verreCompte,
    fondCompte,
    apparenceCompte,
    appliquerCompte,
    enregistrer,
  ]);
  useEffect(() => {
    if (!uid) return;
    brancherCompte((a) => void enregistrer(uid, a).catch(() => {}));
    return () => brancherCompte(null);
  }, [uid, brancherCompte, enregistrer]);
  return null;
}
