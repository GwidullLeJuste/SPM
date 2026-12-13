/**
 * Factures et tickets (collection expenses) : factures fournisseur, essence…
 * L'ouvrier ne voit que les siennes ; le patron et les secrétaires voient tout.
 */
import {
  collection,
  doc,
  type FirestoreError,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import type { Expense } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { type ErrorCallback, stripUndefined } from "./workOrders";

export const EXPENSES = "expenses";

export type ExpenseDraft = Omit<Expense, "id" | "createdAt" | "updatedAt">;
export type ExpensePatch = Partial<
  Omit<
    Expense,
    | "id"
    | "createdAt"
    | "authorId"
    | "driveFileId"
    | "driveFileUrl"
    | "driveFileIds"
  >
>;

/** `authorId` : seulement les siennes (obligatoire pour un ouvrier, voir règles). */
export function subscribeExpenses(
  filter: { authorId?: string | null },
  cb: (list: Expense[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const c: QueryConstraint[] = [];
  if (filter.authorId) c.push(where("authorId", "==", filter.authorId));
  c.push(orderBy("createdAt", "desc"));
  return onSnapshot(
    query(collection(db, EXPENSES), ...c),
    (snap) =>
      cb(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<Expense, "id">),
          id: d.id,
        })),
      ),
    (e: FirestoreError) => onError?.(e),
  );
}

export function subscribeExpense(
  id: string,
  cb: (e: Expense | null) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    doc(db, EXPENSES, id),
    (snap) =>
      cb(
        snap.exists()
          ? { ...(snap.data() as Omit<Expense, "id">), id: snap.id }
          : null,
      ),
    (e: FirestoreError) => onError?.(e),
  );
}

export async function createExpense(draft: ExpenseDraft): Promise<string> {
  const now = Date.now();
  const ref = doc(collection(db, EXPENSES));
  await ecrireDoc({
    type: "set",
    chemin: `${EXPENSES}/${ref.id}`,
    data: stripUndefined({ ...draft, createdAt: now, updatedAt: now }),
  });
  return ref.id;
}

export async function updateExpense(
  id: string,
  patch: ExpensePatch,
): Promise<void> {
  await ecrireDoc({
    type: "update",
    chemin: `${EXPENSES}/${id}`,
    data: stripUndefined({ ...patch, updatedAt: Date.now() }),
  });
}

export async function deleteExpense(id: string): Promise<void> {
  await ecrireDoc({ type: "delete", chemin: `${EXPENSES}/${id}` });
}

/** Id de document créé à l'avance (pour ranger le PDF avant d'enregistrer la facture). */
export function newExpenseId(): string {
  return doc(collection(db, EXPENSES)).id;
}

export async function createExpenseWithId(
  id: string,
  draft: ExpenseDraft,
): Promise<void> {
  if (!draft.photoPaths.length)
    throw new Error(
      "Une facture doit avoir sa photo ou son PDF en pièce jointe.",
    );
  const now = Date.now();
  await ecrireDoc({
    type: "set",
    chemin: `${EXPENSES}/${id}`,
    data: stripUndefined({ ...draft, createdAt: now, updatedAt: now }),
  });
}
