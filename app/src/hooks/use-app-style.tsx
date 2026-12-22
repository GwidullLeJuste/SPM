/**
 * Réglages d'affichage, gardés sur l'appareil seulement : fond d'écran, photo floutée ou
 * non, mode clair / sombre.
 *
 * La photo de fond reste sur l'appareil, rangée dans les données du compte : effacée à la
 * déconnexion et quand un autre compte se connecte (voir lib/fond-photo).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { appliquerApparence } from "@/lib/apparence";

import {
  DEFAUT,
  lireReglages,
  type Reglages,
} from "@/lib/reglages-affichage";

export { FONDS_ECRAN, type FondEcran } from "@/lib/reglages-affichage";

// Nouvelle clé : les anciens choix (verre, couleurs) ne sont pas relus
const CLE = "spm-affichage-3";

type AppStyleContextValue = Reglages & {
  changer: (r: Partial<Reglages>) => void;
  /** Photo de fond du compte connecté (adresse locale), ou null */
  photo: string | null;
  setPhoto: (uri: string | null) => void;
  ready: boolean;
};

const AppStyleContext = createContext<AppStyleContextValue>({
  ...DEFAUT,
  changer: () => {},
  photo: null,
  setPhoto: () => {},
  ready: false,
});

export function AppStyleProvider({ children }: PropsWithChildren) {
  const [reglages, setReglages] = useState<Reglages>(DEFAUT);
  const [photo, setPhoto] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let annule = false;
    AsyncStorage.getItem(CLE)
      .then((texte) => {
        if (annule) return;
        const r = lireReglages(texte);
        setReglages(r);
        appliquerApparence(r.apparence);
      })
      .catch(() => {})
      .finally(() => {
        if (!annule) setReady(true);
      });
    return () => {
      annule = true;
    };
  }, []);

  const changer = useCallback((r: Partial<Reglages>) => {
    setReglages((avant) => {
      const apres = { ...avant, ...r };
      AsyncStorage.setItem(CLE, JSON.stringify(apres)).catch(() => {});
      return apres;
    });
    if (r.apparence) appliquerApparence(r.apparence);
  }, []);

  const value = useMemo(
    () => ({
      ...reglages,
      // « Ma photo » sans photo (autre compte, cache vidé) : le fond par défaut
      fondEcran:
        reglages.fondEcran === "photo" && !photo ? "soleil" : reglages.fondEcran,
      changer,
      photo,
      setPhoto,
      ready,
    }),
    [reglages, changer, photo, ready],
  );
  return <AppStyleContext value={value}>{children}</AppStyleContext>;
}

export function useAppStyle(): AppStyleContextValue {
  return use(AppStyleContext);
}
