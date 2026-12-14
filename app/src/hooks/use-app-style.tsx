/**
 * Affichage : toujours le style iOS (comme les applis Apple), avec ou sans la couche
 * « verre » (surfaces translucides, Liquid Glass sur iOS 26).
 * Lié au compte (fiche utilisateur, champ `affichage`) pour être le même sur téléphone et
 * ordinateur ; gardé aussi sur l'appareil (AsyncStorage) pour s'afficher dès l'ouverture.
 * Le lien avec le compte est fait par <AffichageDuCompte />, placé sous l'AuthProvider.
 *
 *   const { verre, setVerre } = useAppStyle();
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FOND_IDS, type FondId } from "@/constants/theme";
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

export const APP_STYLE_STORAGE_KEY = "spm-style";
export const FOND_STORAGE_KEY = "spm-fond";

type AppStyleContextValue = {
  /** Couche verre par-dessus le style iOS (défaut : non) */
  verre: boolean;
  setVerre: (verre: boolean) => void;
  /** Couleur de fond choisie (défaut : bleu) */
  fond: FondId;
  setFond: (fond: FondId) => void;
  /** true une fois la préférence relue depuis l'appareil */
  ready: boolean;
  /** Applique l'apparence enregistrée sur le compte (sans la renvoyer au compte) */
  appliquerCompte: (a: { verre: boolean; fond: string }) => void;
  /** Où enregistrer chaque changement fait par la personne (son compte), ou null */
  brancherCompte: (
    f: ((a: { verre: boolean; fond: FondId }) => void) | null,
  ) => void;
};

const AppStyleContext = createContext<AppStyleContextValue>({
  verre: false,
  setVerre: () => {},
  fond: "bleu",
  setFond: () => {},
  ready: false,
  appliquerCompte: () => {},
  brancherCompte: () => {},
});

const enregistrerLocal = (verre: boolean, fond: FondId) => {
  AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, verre ? "verre" : "ios").catch(
    () => {},
  );
  AsyncStorage.setItem(FOND_STORAGE_KEY, fond).catch(() => {});
};

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [verre, setVerreState] = useState(false);
  const [fond, setFondState] = useState<FondId>("bleu");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AsyncStorage.getItem(APP_STYLE_STORAGE_KEY),
      AsyncStorage.getItem(FOND_STORAGE_KEY),
    ])
      .then(([stored, storedFond]) => {
        if (cancelled) return;
        setVerreState(stored === "verre");
        if (FOND_IDS.includes(storedFond as FondId))
          setFondState(storedFond as FondId);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const actuel = useRef({ verre, fond });
  useEffect(() => {
    actuel.current = { verre, fond };
  }, [verre, fond]);
  const compte = useRef<((a: { verre: boolean; fond: FondId }) => void) | null>(
    null,
  );

  const changer = useCallback((a: { verre: boolean; fond: FondId }) => {
    setVerreState(a.verre);
    setFondState(a.fond);
    enregistrerLocal(a.verre, a.fond);
    compte.current?.(a);
  }, []);

  const setVerre = useCallback(
    (next: boolean) => changer({ ...actuel.current, verre: next }),
    [changer],
  );
  const setFond = useCallback(
    (next: FondId) => changer({ ...actuel.current, fond: next }),
    [changer],
  );

  const appliquerCompte = useCallback((a: { verre: boolean; fond: string }) => {
    const f = FOND_IDS.includes(a.fond as FondId) ? (a.fond as FondId) : "bleu";
    setVerreState(!!a.verre);
    setFondState(f);
    enregistrerLocal(!!a.verre, f);
  }, []);
  const brancherCompte = useCallback(
    (f: ((a: { verre: boolean; fond: FondId }) => void) | null) => {
      compte.current = f;
    },
    [],
  );

  const value = useMemo(
    () => ({
      verre,
      setVerre,
      fond,
      setFond,
      ready,
      appliquerCompte,
      brancherCompte,
    }),
    [verre, setVerre, fond, setFond, ready, appliquerCompte, brancherCompte],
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
  affichage: { verre: boolean; fond: string } | undefined;
  enregistrer: (
    uid: string,
    a: { verre: boolean; fond: FondId },
  ) => Promise<void>;
}) {
  const { ready, verre, fond, appliquerCompte, brancherCompte } = useAppStyle();
  const premier = useRef({ verre, fond });
  useEffect(() => {
    premier.current = { verre, fond };
  }, [verre, fond]);
  const verreCompte = affichage?.verre;
  const fondCompte = affichage?.fond;
  useEffect(() => {
    if (!uid || !ready) return;
    if (verreCompte === undefined || fondCompte === undefined)
      void enregistrer(uid, premier.current).catch(() => {});
    else appliquerCompte({ verre: verreCompte, fond: fondCompte });
  }, [uid, ready, verreCompte, fondCompte, appliquerCompte, enregistrer]);
  useEffect(() => {
    if (!uid) return;
    brancherCompte((a) => void enregistrer(uid, a).catch(() => {}));
    return () => brancherCompte(null);
  }, [uid, brancherCompte, enregistrer]);
  return null;
}
