/**
 * MODE DÉMO — base de données en mémoire, sauvegardée dans AsyncStorage
 * (localStorage sur le web), avec un petit système d'abonnements pour imiter
 * les mises à jour temps réel de Firestore.
 */
import type { Entreprise } from "@/constants/entreprise";
import type { JournalParametres } from "@/lib/parametres";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
  AppUser,
  Bailleur,
  Contact,
  Evenement,
  Expense,
  Report,
  ReportVersion,
  WorkOrder,
} from "@/types/models";

import { buildSeed } from "./seed";

const STORAGE_KEY = "spm-demo-state-v3";

export interface DemoState {
  version: 1;
  seededAt: number;
  users: Record<string, AppUser>;
  workOrders: Record<string, WorkOrder>;
  reports: Record<string, Report>;
  /** Anciennes versions des attestations (absent des sauvegardes plus anciennes) */
  reportVersions?: Record<string, ReportVersion>;
  contacts: Record<string, Contact>;
  expenses: Record<string, Expense>;
  /** Événements de l'agenda sans bon (absent des sauvegardes plus anciennes) */
  evenements?: Record<string, Evenement>;
  bailleurs: Record<string, Bailleur>;
  /** chemin « Storage » -> URI locale (file://, blob:, data:) */
  files: Record<string, string>;
  /** Paramètres modifiés dans la démo (coordonnées, journal) */
  parametres?: { entreprise?: Entreprise; journal?: JournalParametres[] };
  /** uid de l'utilisateur connecté (démo) */
  sessionUid: string | null;
}

let state: DemoState = buildSeed();
let loaded = false;
const listeners = new Set<() => void>();

export const ready: Promise<void> = (async () => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed?.version === 1) state = parsed;
    }
  } catch {
    // stockage illisible : on garde les données d'exemple
  }
  loaded = true;
})();

export function isLoaded(): boolean {
  return loaded;
}

export function getState(): DemoState {
  return state;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(
      () => undefined,
    );
  }, 200);
}

function notify() {
  setTimeout(() => listeners.forEach((l) => l()), 0);
}

/** Modifie l'état, sauvegarde et prévient les abonnés. */
export async function mutate<T>(fn: (s: DemoState) => T): Promise<T> {
  await ready;
  const result = fn(state);
  persist();
  notify();
  return result;
}

/** Remet les données d'exemple (dates recalculées par rapport à aujourd'hui). */
export async function demoReset(): Promise<void> {
  await ready;
  const sessionUid = state.sessionUid;
  state = { ...buildSeed(), sessionUid };
  persist();
  notify();
}

export function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/**
 * Abonnement temps réel : `compute` est relancé à chaque modification ;
 * `cb` reçoit une copie du résultat (seulement s'il a changé).
 */
export function watch<T>(
  compute: (s: DemoState) => T,
  cb: (value: T) => void,
): () => void {
  let active = true;
  let last: string | undefined;
  const run = () => {
    if (!active) return;
    const value = compute(state);
    const json = JSON.stringify(value) ?? "undefined";
    if (json === last) return;
    last = json;
    cb(clone(value));
  };
  listeners.add(run);
  ready.then(() => setTimeout(run, 0));
  return () => {
    active = false;
    listeners.delete(run);
  };
}

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Délai simulé (réseau) pour les appels « serveur ». */
export function delay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
