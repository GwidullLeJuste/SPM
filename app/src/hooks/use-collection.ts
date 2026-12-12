/**
 * Hooks génériques d'abonnement temps réel (Firestore onSnapshot & co).
 */
import { type DependencyList, useEffect, useState } from 'react';

import { subscribeBpus } from '@/services/bpu';
import { subscribeContacts } from '@/services/contacts';
import { subscribeEvenementsForRange } from '@/services/evenements';
import { subscribeExpense, subscribeExpenses } from '@/services/expenses';
import { subscribeReport, subscribeReports, subscribeReportVersions } from '@/services/reports';
import { subscribeUsers } from '@/services/users';
import { subscribeAllWorkOrders, subscribeOpenWorkOrders, subscribeWorkOrder, subscribeWorkOrdersForRange } from '@/services/workOrders';
import type { AppUser, Bpu, Contact, Evenement, Expense, Report, ReportType, ReportVersion, WorkOrder } from '@/types/models';

/**
 * Fonction d'abonnement : reçoit les callbacks données / erreur et retourne la
 * fonction de désabonnement. Retourner `null` pour ne pas s'abonner (ex. id pas encore connu).
 */
export type SubscribeFn<T> = (onData: (data: T) => void, onError: (error: Error) => void) => (() => void) | null | undefined;

export interface SubscriptionState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
}

/**
 * Abonnement générique : se réabonne quand `deps` change, se désabonne au démontage.
 * Exemple : useSubscription((ok, ko) => subscribeWorkOrder(id, ok, ko), [id])
 */
export function useSubscription<T>(subscribeFn: SubscribeFn<T>, deps: DependencyList): SubscriptionState<T> {
  const [state, setState] = useState<SubscriptionState<T>>({ data: undefined, loading: true, error: null });

  useEffect(() => {
    let active = true;
    setState((s) => ({ data: s.data, loading: true, error: null }));
    let unsubscribe: (() => void) | null | undefined;
    try {
      unsubscribe = subscribeFn(
        (data) => {
          if (active) setState({ data, loading: false, error: null });
        },
        (error) => {
          if (active) setState((s) => ({ data: s.data, loading: false, error }));
        },
      );
      if (!unsubscribe) setState({ data: undefined, loading: false, error: null });
    } catch (e) {
      setState({ data: undefined, loading: false, error: e instanceof Error ? e : new Error(String(e)) });
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}

/** Bons ouverts (temps réel). */
export function useOpenWorkOrders(): SubscriptionState<WorkOrder[]> {
  return useSubscription<WorkOrder[]>((ok, ko) => subscribeOpenWorkOrders(ok, ko), []);
}

/** Tous les bons (temps réel), les plus récents d'abord. */
export function useAllWorkOrders(enabled = true): SubscriptionState<WorkOrder[]> {
  return useSubscription<WorkOrder[]>((ok, ko) => (enabled ? subscribeAllWorkOrders(ok, ko) : null), [enabled]);
}

/** Un bon (temps réel) ; `id` vide => pas d'abonnement. */
export function useWorkOrder(id: string | null | undefined): SubscriptionState<WorkOrder | null> {
  return useSubscription<WorkOrder | null>((ok, ko) => (id ? subscribeWorkOrder(id, ok, ko) : null), [id]);
}

/** Bons avec RDV dans [startMs, endMs[, éventuellement filtrés par ouvrier. */
export function useWorkOrdersForRange(
  startMs: number,
  endMs: number,
  assignedTo?: string | null,
): SubscriptionState<WorkOrder[]> {
  return useSubscription<WorkOrder[]>(
    (ok, ko) => subscribeWorkOrdersForRange(startMs, endMs, ok, { assignedTo: assignedTo ?? undefined }, ko),
    [startMs, endMs, assignedTo],
  );
}

/** Événements sans bon qui commencent dans [startMs, endMs[ (agenda). */
export function useEvenementsForRange(startMs: number, endMs: number, assignedTo?: string | null): SubscriptionState<Evenement[]> {
  return useSubscription<Evenement[]>(
    (ok, ko) => subscribeEvenementsForRange(startMs, endMs, ok, { assignedTo: assignedTo ?? undefined }, ko),
    [startMs, endMs, assignedTo],
  );
}

/** Attestations / devis (temps réel). */
export function useReports(filter: { type?: ReportType; workOrderId?: string } = {}): SubscriptionState<Report[]> {
  return useSubscription<Report[]>((ok, ko) => subscribeReports(filter, ok, ko), [filter.type, filter.workOrderId]);
}

/** Un document (temps réel) ; `id` vide => pas d'abonnement. */
export function useReport(id: string | null | undefined): SubscriptionState<Report | null> {
  return useSubscription<Report | null>((ok, ko) => (id ? subscribeReport(id, ok, ko) : null), [id]);
}

/** Versions d'une attestation (patron et secrétaires) ; `enabled` faux => pas d'abonnement. */
export function useReportVersions(id: string | null | undefined, enabled = true): SubscriptionState<ReportVersion[]> {
  return useSubscription<ReportVersion[]>((ok, ko) => (id && enabled ? subscribeReportVersions(id, ok, ko) : null), [id, enabled]);
}

/** Utilisateurs (admin / secrétaire uniquement, voir règles Firestore). */
export function useUsers(enabled = true): SubscriptionState<AppUser[]> {
  return useSubscription<AppUser[]>((ok, ko) => (enabled ? subscribeUsers(ok, ko) : null), [enabled]);
}

/** Annuaire complet, trié par nom (temps réel). */
export function useContacts(): SubscriptionState<Contact[]> {
  return useSubscription<Contact[]>((ok, ko) => subscribeContacts(ok, ko), []);
}

/** BPU des bailleurs (codes et prix). */
export function useBpus(): SubscriptionState<Bpu[]> {
  return useSubscription<Bpu[]>((ok, ko) => subscribeBpus(ok, ko), []);
}

/** Factures et tickets ; `authorId` : seulement les siennes (ouvrier). `enabled` faux => pas d'abonnement. */
export function useExpenses(authorId: string | null | undefined, enabled = true): SubscriptionState<Expense[]> {
  return useSubscription<Expense[]>((ok, ko) => (enabled ? subscribeExpenses({ authorId }, ok, ko) : null), [authorId, enabled]);
}

export function useExpense(id: string | null | undefined): SubscriptionState<Expense | null> {
  return useSubscription<Expense | null>((ok, ko) => (id ? subscribeExpense(id, ok, ko) : null), [id]);
}
