/**
 * Heures de début « Je commence » partagées entre l'accueil (« Ma journée ») et la fiche
 * d'un bon : un seul état en mémoire pour toute l'appli, enregistré sur l'appareil.
 * Un début noté sur la fiche apparaît donc tout de suite sur l'accueil, resté monté.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useSyncExternalStore } from "react";

import {
  CLE_DEBUTS,
  lireDebuts,
  noterDebut,
  type Debuts,
} from "@/lib/debuts-intervention";

let courant: Debuts = {};
let charge: Promise<void> | null = null;
const abonnes = new Set<() => void>();

function publier(d: Debuts) {
  courant = d;
  abonnes.forEach((f) => f());
}

function charger(): Promise<void> {
  charge ??= AsyncStorage.getItem(CLE_DEBUTS)
    .then((v) => publier({ ...lireDebuts(v), ...courant }))
    .catch(() => undefined);
  return charge;
}

function abonner(f: () => void) {
  abonnes.add(f);
  void charger();
  return () => {
    abonnes.delete(f);
  };
}

const lire = () => courant;

export function useDebutsIntervention() {
  const debuts = useSyncExternalStore(abonner, lire, lire);
  const noter = useCallback((id: string, heure: number) => {
    const n = noterDebut(courant, id, heure);
    publier(n);
    AsyncStorage.setItem(CLE_DEBUTS, JSON.stringify(n)).catch(() => undefined);
  }, []);
  return { debuts, noter };
}
