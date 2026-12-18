/**
 * Hooks génériques d'abonnement temps réel (Firestore onSnapshot & co).
 */
import {
  type DependencyList,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { abonnementsPartages, cleCompte } from "@/lib/abonnements-partages";

import {
  avecEnAttenteDoc,
  avecEnAttenteListe,
  choisir,
} from "@/lib/hors-ligne/logique";
import { enLigne } from "@/lib/hors-ligne/reseau";
import { cleDuCompte } from "@/lib/hors-ligne/compte";
import { ecrire, lire, stockageDisponible } from "@/lib/hors-ligne/stockage";
import { signalerErreur } from "@/lib/session";
import { opsEnAttente, surChangementFile } from "@/services/file-envoi";

import { useAuth } from "@/hooks/use-auth";
import { subscribeAbsences } from "@/services/absences";
import { subscribeBpus } from "@/services/bpu";
import { subscribeCommandes } from "@/services/commandes";
import { subscribeContacts } from "@/services/contacts";
import { subscribeModelesCompteRendu } from "@/services/modelesCompteRendu";
import { subscribeEvenementsForRange } from "@/services/evenements";
import { subscribeExpense, subscribeExpenses } from "@/services/expenses";
import { subscribeSemaines } from "@/services/heures";
import { subscribeRelances } from "@/services/relances";
import {
  subscribeReport,
  subscribeReports,
  subscribeMesValidations,
  subscribeReportVersions,
} from "@/services/reports";
import { subscribeUsers } from "@/services/users";
import {
  subscribeAllWorkOrders,
  subscribeOpenWorkOrders,
  subscribeWorkOrder,
  subscribeWorkOrdersForRange,
} from "@/services/workOrders";
import type {
  Absence,
  AppUser,
  Bpu,
  Commande,
  Contact,
  Evenement,
  Expense,
  ModeleCompteRendu,
  RelanceRemboursement,
  Report,
  ReportType,
  ReportVersion,
  WorkOrder,
  SemaineHeures,
} from "@/types/models";

/**
 * Fonction d'abonnement : reçoit les callbacks données / erreur et retourne la
 * fonction de désabonnement. Retourner `null` pour ne pas s'abonner (ex. id pas encore connu).
 */
type SubscribeFn<T> = (
  onData: (data: T) => void,
  onError: (error: Error) => void,
) => (() => void) | null | undefined;

interface SubscriptionState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
}

/** Clé des données gardées sur le téléphone : « collection|… » ; « collection|doc|id » pour un document. */
type CleCache = string;

type Options<T> = {
  /** Garder les données sur le téléphone sous cette clé (travail sans réseau) */
  cle?: CleCache | null;
  /** Sans réseau et sans données gardées sous `cle` : les reconstituer (autres listes gardées) */
  secours?: () => Promise<T | undefined>;
};

/** Collection et document d'une clé de cache */
function lireCle(cle: string): { collection: string; docId: string | null } {
  const [collection, quoi, id] = cle.split("|");
  return { collection, docId: quoi === "doc" ? (id ?? null) : null };
}

/** Données gardées, avec les modifications faites sans réseau pas encore envoyées */
function avecAttente<T>(cle: string | null | undefined, v: T): T {
  if (!cle || v === undefined) return v;
  const ops = opsEnAttente();
  if (!ops.length) return v;
  const { collection, docId } = lireCle(cle);
  if (docId) return avecEnAttenteDoc(collection, docId, v as never, ops) as T;
  return Array.isArray(v)
    ? (avecEnAttenteListe(collection, v as never, ops) as T)
    : v;
}

/** Mise à jour de l'état (valeur, ou fonction de l'état d'avant). */
type MajEtat<T> = (
  maj: SubscriptionState<T> | ((s: SubscriptionState<T>) => SubscriptionState<T>),
) => void;

/**
 * Ouvre l'abonnement et tient l'état à jour par `setState` : données gardées sur le
 * téléphone (`cle`) montrées tout de suite, secours sans réseau, modifications en attente,
 * erreurs. Renvoie la fonction de fermeture.
 */
function demarrer<T>(
  subscribeFn: SubscribeFn<T>,
  cle: CleCache | null,
  secours: Options<T>["secours"],
  setState: MajEtat<T>,
): () => void {
  let active = true;
  let recu = false; // données du serveur déjà reçues
  let brut: T | undefined; // dernières données (serveur ou téléphone), sans les modifications en attente
  let garde: T | undefined; // données gardées sur le téléphone
  // fichier du compte connecté à l'ouverture : une réponse tardive n'est jamais gardée
  // sous un autre compte
  const fichier = cle ? cleDuCompte(cle) : null;
  const montrer = (v: T | undefined, error: Error | null = null) => {
    brut = v;
    if (active)
      setState({
        data: v === undefined ? v : avecAttente(cle, v),
        loading: false,
        error,
      });
  };
  if (fichier) {
    void lire<T>(fichier)
      .then(
        async (g) =>
          g ?? (!enLigne() && secours ? await secours() : undefined),
      )
      .then((g) => {
        garde = g;
        if (g !== undefined && !recu) montrer(g);
      });
  }
  const offFile = cle
    ? surChangementFile(() => brut !== undefined && montrer(brut))
    : undefined;

  let unsubscribe: (() => void) | null | undefined;
  try {
    unsubscribe = subscribeFn(
      (data) => {
        recu = true;
        const { valeur, aGarder } = choisir(data, garde, enLigne());
        if (aGarder && fichier) {
          garde = data;
          void ecrire(fichier, data);
        }
        montrer(valeur);
      },
      (error) => {
        // accès refusé : compte désactivé ou droits changés ? (session revérifiée)
        signalerErreur(error);
        // sans réseau, les données gardées restent affichées
        if (garde !== undefined) montrer(garde);
        else if (active)
          setState((s) => ({ data: s.data, loading: false, error }));
      },
    );
    // Rien à suivre (pas d'id…) ou abonnement refusé : c'est la réponse du système externe.
    if (!unsubscribe) setState({ data: undefined, loading: false, error: null });
  } catch (e) {
    setState({
      data: undefined,
      loading: false,
      error: e instanceof Error ? e : new Error(String(e)),
    });
  }
  return () => {
    active = false;
    offFile?.();
    unsubscribe?.();
  };
}

/**
 * Abonnement générique : se réabonne quand `deps` change, se désabonne au démontage.
 * Avec `cle` (téléphone) : les dernières données reçues sont gardées sur le téléphone et
 * affichées tout de suite au démarrage, puis sans réseau.
 * Exemple : useSubscription((ok, ko) => subscribeWorkOrder(id, ok, ko), [id], { cle: `workOrders|doc|${id}` })
 */
function useSubscription<T>(
  subscribeFn: SubscribeFn<T>,
  deps: DependencyList,
  options: Options<T> = {},
): SubscriptionState<T> {
  const [state, setState] = useState<SubscriptionState<T>>({
    data: undefined,
    loading: true,
    error: null,
  });
  const cle = stockageDisponible ? (options.cle ?? null) : null;
  // Nouvel abonnement (deps ou clé changées) : « en cours », en gardant les données d'avant,
  // dès ce rendu (pas d'image avec l'ancienne erreur ou loading à false)
  const [abonnement, setAbonnement] = useState<DependencyList>(() => [
    ...deps,
    cle,
  ]);
  const actuel = [...deps, cle];
  if (
    actuel.length !== abonnement.length ||
    actuel.some((d, i) => !Object.is(d, abonnement[i]))
  ) {
    setAbonnement(actuel);
    setState((s) => ({ data: s.data, loading: true, error: null }));
  }

  useEffect(
    () => demarrer(subscribeFn, cle, options.secours, setState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [...deps, cle],
  );

  return state;
}

/**
 * Comme `useSubscription`, mais tous les composants qui suivent la même `requete` (avec le
 * même compte : uid, rôle, droits) partagent un seul abonnement et un seul état
 * (`lib/abonnements-partages`). `requete` doit contenir tout ce qui change la requête.
 * Seulement pour des requêtes sans `secours` propre à un composant.
 */
function useSubscriptionPartagee<T>(
  requete: string,
  subscribeFn: SubscribeFn<T>,
  options: Options<T> = {},
): SubscriptionState<T> {
  const { user, role } = useAuth();
  const compte = cleCompte(user, role);
  const cle = stockageDisponible ? (options.cle ?? null) : null;
  const partage = `${compte}#${requete}#${cle ?? ""}`;

  const ecouter = useCallback(
    (ecouteur: () => void) =>
      abonnementsPartages.ecouter<T>(
        partage,
        (maj) => demarrer(subscribeFn, cle, options.secours, maj),
        ecouteur,
      ),
    // subscribeFn, cle et secours ne changent qu'avec `partage`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partage],
  );
  const lireEtat = useCallback(
    () => abonnementsPartages.lire<T>(partage),
    [partage],
  );
  const etat = useSyncExternalStore(ecouter, lireEtat, lireEtat);

  // Nouvel abonnement (requête changée, même compte) : en attendant ses premières données,
  // on garde celles d'avant (comme useSubscription) ; jamais celles d'un autre compte.
  const [suivi, setSuivi] = useState<{ partage: string; avant: T | undefined }>(
    { partage, avant: undefined },
  );
  let avant = suivi.avant;
  if (suivi.partage !== partage) {
    const ancien = abonnementsPartages.lire<T>(suivi.partage);
    const memeCompte = suivi.partage.startsWith(`${compte}#`);
    avant = !memeCompte ? undefined : ancien.herite ? suivi.avant : ancien.data;
    setSuivi({ partage, avant });
  }

  return useMemo(
    () =>
      etat.herite
        ? { data: avant, loading: etat.loading, error: etat.error }
        : { data: etat.data, loading: etat.loading, error: etat.error },
    [etat, avant],
  );
}

/** Liste de bons gardée sur le téléphone pour le compte connecté. */
async function bonsGardes(cle: string): Promise<WorkOrder[] | undefined> {
  const fichier = cleDuCompte(cle);
  return fichier ? lire<WorkOrder[]>(fichier) : undefined;
}

/** Bons gardés sur le téléphone dont le rendez-vous tombe dans [start, end[ (secours sans réseau). */
async function bonsGardesPourPeriode(
  start: number,
  end: number,
  assignedTo?: string | null,
): Promise<WorkOrder[] | undefined> {
  const tous = (await bonsGardes("workOrders|tous")) ??
    (await bonsGardes("workOrders|ouverts"));
  return tous?.filter(
    (w) =>
      w.rdv &&
      w.rdv.start >= start &&
      w.rdv.start < end &&
      (!assignedTo || (w.assignedTo ?? []).includes(assignedTo)),
  );
}

/** Un bon gardé sur le téléphone (dans une liste), sinon undefined. */
async function bonGarde(id: string): Promise<WorkOrder | null | undefined> {
  for (const cle of ["workOrders|tous", "workOrders|ouverts"]) {
    const w = (await bonsGardes(cle))?.find((x) => x.id === id);
    if (w) return w;
  }
  return undefined;
}

/** Bons ouverts (temps réel). */
export function useOpenWorkOrders(): SubscriptionState<WorkOrder[]> {
  return useSubscriptionPartagee<WorkOrder[]>(
    "workOrders|ouverts",
    (ok, ko) => subscribeOpenWorkOrders(ok, ko),
    { cle: "workOrders|ouverts" },
  );
}

/** Tous les bons (temps réel), les plus récents d'abord. */
export function useAllWorkOrders(
  enabled = true,
): SubscriptionState<WorkOrder[]> {
  return useSubscriptionPartagee<WorkOrder[]>(
    enabled ? "workOrders|tous" : "workOrders|tous|non",
    (ok, ko) => (enabled ? subscribeAllWorkOrders(ok, ko) : null),
    {
      cle: enabled ? "workOrders|tous" : null,
    },
  );
}

/** Un bon (temps réel) ; `id` vide => pas d'abonnement. */
export function useWorkOrder(
  id: string | null | undefined,
): SubscriptionState<WorkOrder | null> {
  return useSubscription<WorkOrder | null>(
    (ok, ko) => (id ? subscribeWorkOrder(id, ok, ko) : null),
    [id],
    {
      cle: id ? `workOrders|doc|${id}` : null,
      secours: id ? () => bonGarde(id) : undefined,
    },
  );
}

/** Bons avec RDV dans [startMs, endMs[, éventuellement filtrés par ouvrier. */
export function useWorkOrdersForRange(
  startMs: number,
  endMs: number,
  assignedTo?: string | null,
): SubscriptionState<WorkOrder[]> {
  return useSubscription<WorkOrder[]>(
    (ok, ko) =>
      subscribeWorkOrdersForRange(
        startMs,
        endMs,
        ok,
        { assignedTo: assignedTo ?? undefined },
        ko,
      ),
    [startMs, endMs, assignedTo],
    {
      cle: `workOrders|rdv|${startMs}|${endMs}|${assignedTo ?? ""}`,
      secours: () => bonsGardesPourPeriode(startMs, endMs, assignedTo),
    },
  );
}

/** Événements sans bon qui commencent dans [startMs, endMs[ (agenda). */
export function useEvenementsForRange(
  startMs: number,
  endMs: number,
  assignedTo?: string | null,
): SubscriptionState<Evenement[]> {
  return useSubscription<Evenement[]>(
    (ok, ko) =>
      subscribeEvenementsForRange(
        startMs,
        endMs,
        ok,
        { assignedTo: assignedTo ?? undefined },
        ko,
      ),
    [startMs, endMs, assignedTo],
    { cle: `evenements|rdv|${startMs}|${endMs}|${assignedTo ?? ""}` },
  );
}

/**
 * Congés et arrêts maladie qui ne sont pas finis avant `depuisIso` (toute l'équipe). Le motif
 * n'est connu que du bureau, et de chacun pour ses propres absences.
 */
export function useAbsences(
  depuisIso: string,
  enabled = true,
): SubscriptionState<Absence[]> {
  const { user, role } = useAuth();
  const uid = user?.uid ?? "";
  const tout = !!role && role !== "ouvrier";
  return useSubscription<Absence[]>(
    (ok, ko) =>
      enabled
        ? subscribeAbsences(depuisIso, ok, ko, uid ? { uid, tout } : null)
        : null,
    [depuisIso, enabled, uid, tout],
    { cle: enabled ? `absences|${depuisIso}|${tout ? "bureau" : uid}` : null },
  );
}

/** Semaines d'heures dont le lundi est entre `du` et `au` : d'un technicien, ou de tous (bureau). */
export function useSemainesHeures(
  uid: string | null,
  du: string,
  au: string,
  enabled = true,
): SubscriptionState<SemaineHeures[]> {
  return useSubscription<SemaineHeures[]>(
    (ok, ko) => (enabled ? subscribeSemaines(uid, du, au, ok, ko) : null),
    [uid, du, au, enabled],
    { cle: enabled ? `heures|${uid ?? "tous"}|${du}|${au}` : null },
  );
}

/** Commandes de matériel : toutes (patron, secrétaires) ou celles de `uid`. */
export function useCommandes(
  uid: string | null | undefined,
  tout: boolean,
): SubscriptionState<Commande[]> {
  return useSubscription<Commande[]>(
    (ok, ko) => (uid ? subscribeCommandes(ok, { tout, uid }, ko) : null),
    [uid, tout],
    {
      cle: uid ? `commandes|${tout ? "tout" : uid}` : null,
    },
  );
}

/** Attestations / devis (temps réel). */
export function useReports(
  filter: { type?: ReportType; workOrderId?: string } = {},
): SubscriptionState<Report[]> {
  const { type, workOrderId } = filter;
  return useSubscriptionPartagee<Report[]>(
    `reports|${type ?? ""}|${workOrderId ?? ""}`,
    (ok, ko) => subscribeReports({ type, workOrderId }, ok, ko),
    {
      cle: `reports|${type ?? ""}|${workOrderId ?? ""}`,
    },
  );
}

/** Un document (temps réel) ; `id` vide => pas d'abonnement. */
export function useReport(
  id: string | null | undefined,
): SubscriptionState<Report | null> {
  return useSubscription<Report | null>(
    (ok, ko) => (id ? subscribeReport(id, ok, ko) : null),
    [id],
    {
      cle: id ? `reports|doc|${id}` : null,
      secours: id
        ? async () => {
            const liste = cleDuCompte("reports||");
            return liste
              ? (await lire<Report[]>(liste))?.find((r) => r.id === id)
              : undefined;
          }
        : undefined,
    },
  );
}

/** Mes versions « validation » d'un document (technicien) ; `enabled` faux => pas d'abonnement. */
export function useMesValidations(
  id: string | null | undefined,
  uid: string | null | undefined,
  enabled = true,
): SubscriptionState<ReportVersion[]> {
  return useSubscription<ReportVersion[]>(
    (ok, ko) =>
      id && uid && enabled ? subscribeMesValidations(id, uid, ok, ko) : null,
    [id, uid, enabled],
  );
}

/** Versions d'une attestation (patron et secrétaires) ; `enabled` faux => pas d'abonnement. */
export function useReportVersions(
  id: string | null | undefined,
  enabled = true,
): SubscriptionState<ReportVersion[]> {
  return useSubscription<ReportVersion[]>(
    (ok, ko) => (id && enabled ? subscribeReportVersions(id, ok, ko) : null),
    [id, enabled],
  );
}

/** Utilisateurs (admin / secrétaire uniquement, voir règles Firestore). */
export function useUsers(enabled = true): SubscriptionState<AppUser[]> {
  return useSubscriptionPartagee<AppUser[]>(
    enabled ? "users|tous" : "users|tous|non",
    (ok, ko) => (enabled ? subscribeUsers(ok, ko) : null),
    { cle: enabled ? "users|tous" : null },
  );
}

/** Annuaire complet, trié par nom (temps réel). */
export function useContacts(): SubscriptionState<Contact[]> {
  return useSubscriptionPartagee<Contact[]>(
    "contacts|tous",
    (ok, ko) => subscribeContacts(ok, ko),
    { cle: "contacts|tous" },
  );
}

/** BPU des bailleurs (codes et prix). */
/** Comptes-rendus corrigés par le bureau, par codes BPU (tous les comptes). */
export function useModelesCompteRendu(): SubscriptionState<
  ModeleCompteRendu[]
> {
  return useSubscriptionPartagee<ModeleCompteRendu[]>(
    "modelesCR|tous",
    (ok, ko) => subscribeModelesCompteRendu(ok, ko),
    { cle: "modelesCR|tous" },
  );
}

export function useBpus(): SubscriptionState<Bpu[]> {
  return useSubscriptionPartagee<Bpu[]>(
    "bpu|tous",
    (ok, ko) => subscribeBpus(ok, ko),
    { cle: "bpu|tous" },
  );
}

/** Demandes de remboursement : la sienne (`uid`) ou toutes (`tout`, patron / secrétaires). */
export function useRelances(
  uid: string | null | undefined,
  tout: boolean,
): SubscriptionState<RelanceRemboursement[]> {
  return useSubscription<RelanceRemboursement[]>(
    (ok, ko) =>
      tout
        ? subscribeRelances(null, ok, ko)
        : uid
          ? subscribeRelances(uid, ok, ko)
          : null,
    [uid, tout],
  );
}

/** Factures et tickets ; `authorId` : seulement les siennes (ouvrier). `enabled` faux => pas d'abonnement. */
export function useExpenses(
  authorId: string | null | undefined,
  enabled = true,
): SubscriptionState<Expense[]> {
  return useSubscription<Expense[]>(
    (ok, ko) => (enabled ? subscribeExpenses({ authorId }, ok, ko) : null),
    [authorId, enabled],
    {
      cle: enabled ? `expenses|${authorId ?? ""}` : null,
    },
  );
}

export function useExpense(
  id: string | null | undefined,
): SubscriptionState<Expense | null> {
  return useSubscription<Expense | null>(
    (ok, ko) => (id ? subscribeExpense(id, ok, ko) : null),
    [id],
    {
      cle: id ? `expenses|doc|${id}` : null,
    },
  );
}
