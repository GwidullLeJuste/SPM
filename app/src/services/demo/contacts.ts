/**
 * MODE DÉMO — remplace services/contacts.ts.
 * Si la démo est servie avec un fichier annuaire/annuaire.json (ancien « Annuaire SPM »,
 * jamais dans le dépôt), c'est lui qui remplit l'annuaire ; sinon les fiches inventées.
 */
import type { Unsubscribe } from 'firebase/firestore';

import { fromLegacy, type LegacyEntry, sortContacts } from '@/lib/annuaire';
import type { Contact } from '@/types/models';

import { watch } from './store';
import type { ErrorCallback } from './workOrders';

export const CONTACTS = 'contacts';

const base = () => (globalThis as { __B?: string }).__B ?? '/';

let realPromise: Promise<Contact[] | null> | null = null;
function loadReal(): Promise<Contact[] | null> {
  realPromise ??= fetch(`${base()}annuaire/annuaire.json`)
    .then((r) => (r.ok && /json/.test(r.headers.get('content-type') ?? 'json') ? r.json() : null))
    .then((data: LegacyEntry[] | null) => (Array.isArray(data) && data.length ? sortContacts(fromLegacy(data, 'annuaire/')) : null))
    .catch(() => null);
  return realPromise;
}

export function subscribeContacts(cb: (contacts: Contact[]) => void, _onError?: ErrorCallback): Unsubscribe {
  let active = true;
  let stop: (() => void) | null = null;
  loadReal().then((real) => {
    if (!active) return;
    if (real) cb(real);
    else stop = watch((s) => sortContacts(Object.values(s.contacts)), cb);
  });
  return () => {
    active = false;
    stop?.();
  };
}
