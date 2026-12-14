/**
 * Affichage : toujours le style iOS (comme les applis Apple), avec ou sans la couche
 * « verre » (surfaces translucides, Liquid Glass sur iOS 26).
 * Mémorisé sur l'appareil (AsyncStorage, clé 'spm-style' : « verre » ou « ios »).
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
};

const AppStyleContext = createContext<AppStyleContextValue>({
  verre: false,
  setVerre: () => {},
  fond: "bleu",
  setFond: () => {},
  ready: false,
});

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

  const value = useMemo(
    () => ({ verre, setVerre, fond, setFond, ready }),
    [verre, setVerre, fond, setFond, ready],
  );
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}
