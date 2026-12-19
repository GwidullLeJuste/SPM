/**
 * MODE DÉMO — base de données en mémoire, sauvegardée dans AsyncStorage
 * (localStorage sur le web), avec un petit système d'abonnements pour imiter
 * les mises à jour temps réel de Firestore.
 */
import type { Entreprise } from "@/constants/entreprise";
import type { JournalParametres } from "@/lib/parametres";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
  Absence,
  AppUser,
  Bailleur,
  Commande,
  Contact,
  Evenement,
  Expense,
  ModeleCompteRendu,
  Report,
  ReportVersion,
  WorkOrder,
  RelanceRemboursement,
  Retour,
  SemaineHeures,
} from "@/types/models";

import { buildSeed, DEMO_UIDS } from "./seed";

// v8 (19/12) : nouvelle démo, comptes sans l'ancien réglage « verre » enregistré
const STORAGE_KEY = "spm-demo-state-v8";

export interface DemoState {
  version: 1;
  seededAt: number;
  users: Record<string, AppUser>;
  workOrders: Record<string, WorkOrder>;
  reports: Record<string, Report>;
  /** Anciennes versions des attestations (absent des sauvegardes plus anciennes) */
  reportVersions?: Record<string, ReportVersion>;
  /** Comptes-rendus corrigés par le bureau, par codes BPU (absent des sauvegardes plus anciennes) */
  modelesCompteRendu?: Record<string, ModeleCompteRendu>;
  contacts: Record<string, Contact>;
  expenses: Record<string, Expense>;
  /** Événements de l'agenda sans bon (absent des sauvegardes plus anciennes) */
  evenements?: Record<string, Evenement>;
  /** Congés et arrêts maladie (absent des sauvegardes plus anciennes) */
  absences?: Record<string, Absence>;
  /** Heures de travail des techniciens, par semaine (absent des sauvegardes plus anciennes) */
  heures?: Record<string, SemaineHeures>;
  /** Commandes de matériel (absent des sauvegardes plus anciennes) */
  commandes?: Record<string, Commande>;
  /** Demandes de remboursement des techniciens (absent des sauvegardes plus anciennes) */
  relances?: Record<string, RelanceRemboursement>;
  /** Signalements (bug, modification) envoyés depuis les Paramètres */
  retours?: Record<string, Retour>;
  bailleurs: Record<string, Bailleur>;
  /** chemin « Storage » -> URI locale (file://, blob:, data:) */
  files: Record<string, string>;
  /** Paramètres modifiés dans la démo (coordonnées, journal) */
  parametres?: {
    entreprise?: Entreprise;
    journal?: JournalParametres[];
    /** Coordonnées tapées avant le 16/12 effacées (elles pouvaient être les vraies) */
    fictives?: boolean;
  };
  /** Prochain numéro de devis (absent des sauvegardes plus anciennes) */
  compteurs?: { devis?: number };
  /** uid de l'utilisateur connecté (démo) */
  sessionUid: string | null;
}

let state: DemoState = buildSeed();

const base = () => (globalThis as { __B?: string }).__B ?? "/";

/**
 * Exemples privés (vrais documents de l'entreprise) : fichier exemples/exemples.json servi
 * avec la démo seulement, jamais dans le dépôt. Ajoutés s'ils ne sont pas déjà là, pour
 * garder les modifications faites dans la démo.
 */
type Exemples = { reports?: Report[]; workOrders?: WorkOrder[] };
let exemplesPromise: Promise<Exemples | null> | null = null;
function chargerExemples(): Promise<Exemples | null> {
  exemplesPromise ??= fetch(`${base()}exemples/exemples.json`)
    .then((r) =>
      r.ok && /json/.test(r.headers.get("content-type") ?? "json")
        ? (r.json() as Promise<Exemples>)
        : null,
    )
    .catch(() => null);
  return exemplesPromise;
}
async function ajouterExemples(s: DemoState) {
  const ex = typeof fetch === "function" ? await chargerExemples() : null;
  for (const r of ex?.reports ?? []) s.reports[r.id] ??= r;
  for (const w of ex?.workOrders ?? []) s.workOrders[w.id] ??= w;
}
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
  // Coordonnées (RIB…) tapées dans la démo avant le 16/12 : effacées une fois, la démo
  // repart des coordonnées inventées
  if (!state.parametres?.fictives) {
    state.parametres = { fictives: true };
    persist();
  }
  // Sauvegarde d'avant les commandes de matériel : on ajoute celles d'exemple
  state.commandes ??= buildSeed().commandes;
  // Compte de Ludwig : mis à jour dans les sauvegardes plus anciennes
  const ludwig = state.users[DEMO_UIDS.ouvrier1];
  if (ludwig) {
    delete ludwig.droitsSecretaire;
    ludwig.role = "admin";
    ludwig.technicien = true;
  }
  // Samantha : droits du patron, affichée « Secrétaire »
  const samantha = state.users[DEMO_UIDS.secretaire];
  if (samantha && !samantha.afficheSecretaire) {
    samantha.role = "admin";
    samantha.afficheSecretaire = true;
  }
  await ajouterExemples(state);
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
  await ajouterExemples(state);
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
