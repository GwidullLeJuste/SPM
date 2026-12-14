/** MODE DÉMO — remplace services/expenses.ts (mêmes exports, données en mémoire). */
import type { Unsubscribe } from "firebase/firestore";

import type { Expense } from "@/types/models";

import { clone, mutate, newId, watch } from "./store";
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

export function subscribeExpenses(
  filter: { authorId?: string | null },
  cb: (list: Expense[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.expenses)
        .filter((e) => !filter.authorId || e.authorId === filter.authorId)
        .sort((a, b) => b.createdAt - a.createdAt),
    cb,
  );
}

export function subscribeExpense(
  id: string,
  cb: (e: Expense | null) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => s.expenses[id] ?? null, cb);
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
  await mutate((s) => {
    s.expenses[id] = stripUndefined({
      ...clone(draft),
      id,
      createdAt: now,
      updatedAt: now,
    }) as Expense;
  });
}

export function newExpenseId(): string {
  return newId("exp");
}

export async function createExpense(draft: ExpenseDraft): Promise<string> {
  const id = newExpenseId();
  await createExpenseWithId(id, draft);
  return id;
}

export async function updateExpense(
  id: string,
  patch: ExpensePatch,
): Promise<void> {
  await mutate((s) => {
    const cur = s.expenses[id];
    if (!cur) throw new Error("Facture introuvable.");
    s.expenses[id] = {
      ...cur,
      ...stripUndefined(clone(patch)),
      updatedAt: Date.now(),
    } as Expense;
  });
}

export async function deleteExpense(id: string): Promise<void> {
  await mutate((s) => {
    delete s.expenses[id];
  });
}
