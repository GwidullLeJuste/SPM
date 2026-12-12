/** Démo : événements de l'agenda sans bon, en mémoire (voir services/evenements.ts). */
import type { Unsubscribe } from 'firebase/firestore';

import type { Evenement } from '@/types/models';

import { mutate, newId, watch } from './store';
import { type ErrorCallback, requireUid } from './workOrders';

export const EVENEMENTS = 'evenements';

export type EvenementInput = Pick<Evenement, 'titre' | 'lieu' | 'notes' | 'rdv' | 'assignedTo'>;

export function subscribeEvenementsForRange(
  startMs: number,
  endMs: number,
  cb: (evenements: Evenement[]) => void,
  options: { assignedTo?: string } = {},
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch(
    (s) =>
      Object.values(s.evenements ?? {})
        .filter((e) => e.rdv.start >= startMs && e.rdv.start < endMs)
        .filter((e) => !options.assignedTo || e.assignedTo.includes(options.assignedTo))
        .sort((a, b) => a.rdv.start - b.rdv.start),
    cb,
  );
}

export async function createEvenement(input: EvenementInput): Promise<string> {
  const uid = requireUid();
  const now = Date.now();
  const id = newId('ev');
  await mutate((s) => {
    s.evenements = { ...(s.evenements ?? {}), [id]: { ...input, titre: input.titre.trim(), id, createdBy: uid, createdAt: now, updatedAt: now } };
  });
  return id;
}

export async function updateEvenement(id: string, patch: Partial<EvenementInput>): Promise<void> {
  requireUid();
  await mutate((s) => {
    const cur = s.evenements?.[id];
    if (!cur) throw new Error('Élément introuvable.');
    s.evenements![id] = { ...cur, ...patch, updatedAt: Date.now() };
  });
}

export async function deleteEvenement(id: string): Promise<void> {
  requireUid();
  await mutate((s) => {
    if (s.evenements) delete s.evenements[id];
  });
}
