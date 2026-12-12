/**
 * Style d'affichage choisi par l'utilisateur : « verre » (défaut) ou « classique ».
 * Mémorisé sur l'appareil (AsyncStorage, clé 'spm-style').
 *
 *   const { style, setStyle } = useAppStyle();
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

export type AppStyle = 'verre' | 'classique';

export const APP_STYLE_STORAGE_KEY = 'spm-style';

type AppStyleContextValue = {
  style: AppStyle;
  setStyle: (style: AppStyle) => void;
  /** true une fois la préférence relue depuis l'appareil */
  ready: boolean;
};

const AppStyleContext = createContext<AppStyleContextValue>({
  style: 'verre',
  setStyle: () => {},
  ready: false,
});

function isAppStyle(value: unknown): value is AppStyle {
  return value === 'verre' || value === 'classique';
}

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [style, setStyleState] = useState<AppStyle>('verre');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(APP_STYLE_STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && isAppStyle(stored)) setStyleState(stored);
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

  const value = useMemo(() => ({ style, setStyle, ready }), [style, setStyle, ready]);
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}
