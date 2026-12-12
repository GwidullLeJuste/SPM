/**
 * Factures et tickets (collection expenses) : factures fournisseur, essence…
 * L'ouvrier ne voit que les siennes ; le patron et les secrétaires voient tout.
 */
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type FirestoreError,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type QueryConstraint,
  type Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';

import type { Expense } from '@/types/models';

import { db } from './firebase';
import { type ErrorCallback, stripUndefined } from './workOrders';

export const EXPENSES = 'expenses';

export type ExpenseDraft = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;
export type ExpensePatch = Partial<Omit<Expense, 'id' | 'createdAt' | 'authorId' | 'driveFileId' | 'driveFileUrl' | 'driveFileIds'>>;

/** `authorId` : seulement les siennes (obligatoire pour un ouvrier, voir règles). */
export function subscribeExpenses(filter: { authorId?: string | null }, cb: (list: Expense[]) => void, onError?: ErrorCallback): Unsubscribe {
  const c: QueryConstraint[] = [];
  if (filter.authorId) c.push(where('authorId', '==', filter.authorId));
  c.push(orderBy('createdAt', 'desc'));
  return onSnapshot(
    query(collection(db, EXPENSES), ...c),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Expense, 'id'>), id: d.id }))),
    (e: FirestoreError) => onError?.(e),
  );
}

export function subscribeExpense(id: string, cb: (e: Expense | null) => void, onError?: ErrorCallback): Unsubscribe {
  return onSnapshot(
    doc(db, EXPENSES, id),
    (snap) => cb(snap.exists() ? ({ ...(snap.data() as Omit<Expense, 'id'>), id: snap.id }) : null),
    (e: FirestoreError) => onError?.(e),
  );
}

export async function createExpense(draft: ExpenseDraft): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(collection(db, EXPENSES), stripUndefined({ ...draft, createdAt: now, updatedAt: now }));
  return ref.id;
}

export async function updateExpense(id: string, patch: ExpensePatch): Promise<void> {
  await updateDoc(doc(db, EXPENSES, id), stripUndefined({ ...patch, updatedAt: Date.now() }));
}

export async function deleteExpense(id: string): Promise<void> {
  await deleteDoc(doc(db, EXPENSES, id));
}

/** Id de document créé à l'avance (pour ranger le PDF avant d'enregistrer la facture). */
export function newExpenseId(): string {
  return doc(collection(db, EXPENSES)).id;
}

export async function createExpenseWithId(id: string, draft: ExpenseDraft): Promise<void> {
  const now = Date.now();
  await setDoc(doc(db, EXPENSES, id), stripUndefined({ ...draft, createdAt: now, updatedAt: now }));
}
