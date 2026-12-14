/**
 * Affichage : toujours le style iOS (comme les applis Apple), avec ou sans la couche
 * « verre » (surfaces translucides, Liquid Glass sur iOS 26).
 * Mémorisé sur l'appareil (AsyncStorage, clé 'spm-style' : « verre » ou « ios »).
 * Mode clair ou sombre (clé 'spm-apparence', défaut : sombre) et couleurs (défaut : marine).
 *
 *   const { verre, setVerre } = useAppStyle();
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FOND_IDS, type FondId } from "@/constants/theme";
import { appliquerApparence, type Apparence } from "@/lib/apparence";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

export const APP_STYLE_STORAGE_KEY = "spm-style";
export const FOND_STORAGE_KEY = "spm-fond";
export const APPARENCE_STORAGE_KEY = "spm-apparence";

type AppStyleContextValue = {
  /** Couche verre par-dessus le style iOS (défaut : oui) */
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
};

const AppStyleContext = createContext<AppStyleContextValue>({
  verre: true,
  setVerre: () => {},
  fond: "marine",
  setFond: () => {},
  apparence: "sombre",
  setApparence: () => {},
  ready: false,
});

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [verre, setVerreState] = useState(true);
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
        setVerreState(stored !== "ios");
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

  const setVerre = useCallback((next: boolean) => {
    setVerreState(next);
    AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, next ? "verre" : "ios").catch(
      () => {},
    );
  }, []);

  const setFond = useCallback((next: FondId) => {
    setFondState(next);
    AsyncStorage.setItem(FOND_STORAGE_KEY, next).catch(() => {});
  }, []);

  const setApparence = useCallback((next: Apparence) => {
    setApparenceState(next);
    appliquerApparence(next);
    AsyncStorage.setItem(APPARENCE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ verre, setVerre, fond, setFond, apparence, setApparence, ready }),
    [verre, setVerre, fond, setFond, apparence, setApparence, ready],
  );
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}
