/**
 * Événements de l'agenda sans bon (collection evenements) : réunion, livraison,
 * rendez-vous fournisseur… Horodatages en epoch ms.
 */
import {
  collection,
  deleteDoc,
  doc,
  type FirestoreError,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
  setDoc,
  type Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';

import type { Evenement } from '@/types/models';

import { db } from './firebase';
import { type ErrorCallback, requireUid, stripUndefined } from './workOrders';

export const EVENEMENTS = 'evenements';

export type EvenementInput = Pick<Evenement, 'titre' | 'lieu' | 'notes' | 'rdv' | 'assignedTo'>;

/** Événements qui commencent dans [startMs, endMs[ ; `assignedTo` : ceux de cette personne. */
export function subscribeEvenementsForRange(
  startMs: number,
  endMs: number,
  cb: (evenements: Evenement[]) => void,
  options: { assignedTo?: string } = {},
  onError?: ErrorCallback,
): Unsubscribe {
  const constraints: QueryConstraint[] = [];
  if (options.assignedTo) constraints.push(where('assignedTo', 'array-contains', options.assignedTo));
  constraints.push(where('rdv.start', '>=', startMs), where('rdv.start', '<', endMs), orderBy('rdv.start', 'asc'));
  return onSnapshot(
    query(collection(db, EVENEMENTS), ...constraints),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Omit<Evenement, 'id'>), id: d.id }))),
    (e: FirestoreError) => onError?.(e),
  );
}

export async function createEvenement(input: EvenementInput): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const ref = doc(collection(db, EVENEMENTS));
  await setDoc(ref, stripUndefined({ ...input, titre: input.titre.trim(), createdBy: uid, createdAt: now, updatedAt: now }));
  return ref.id;
}

export async function updateEvenement(id: string, patch: Partial<EvenementInput>): Promise<void> {
  requireUid();
  await updateDoc(doc(db, EVENEMENTS, id), stripUndefined({ ...patch, updatedAt: Date.now() }));
}

export async function deleteEvenement(id: string): Promise<void> {
  requireUid();
  await deleteDoc(doc(db, EVENEMENTS, id));
}
