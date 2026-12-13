/**
 * Style d'affichage choisi par l'utilisateur : « ios » (défaut, comme les applis Apple),
 * « verre » ou « classique ».
 * Mémorisé sur l'appareil (AsyncStorage, clé 'spm-style').
 *
 *   const { style, setStyle } = useAppStyle();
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

export type AppStyle = "ios" | "verre" | "classique";

export const APP_STYLE_STORAGE_KEY = "spm-style";
export const FOND_STORAGE_KEY = "spm-fond";

type AppStyleContextValue = {
  style: AppStyle;
  setStyle: (style: AppStyle) => void;
  /** Couleur de fond choisie (défaut : bleu) */
  fond: FondId;
  setFond: (fond: FondId) => void;
  /** true une fois la préférence relue depuis l'appareil */
  ready: boolean;
};

const AppStyleContext = createContext<AppStyleContextValue>({
  style: "ios",
  setStyle: () => {},
  fond: "bleu",
  setFond: () => {},
  ready: false,
});

function isAppStyle(value: unknown): value is AppStyle {
  return value === "ios" || value === "verre" || value === "classique";
}

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [style, setStyleState] = useState<AppStyle>("ios");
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
        if (isAppStyle(stored)) setStyleState(stored);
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

  const setStyle = useCallback((next: AppStyle) => {
    setStyleState(next);
    AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const setFond = useCallback((next: FondId) => {
    setFondState(next);
    AsyncStorage.setItem(FOND_STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ style, setStyle, fond, setFond, ready }),
    [style, setStyle, fond, setFond, ready],
  );
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}
