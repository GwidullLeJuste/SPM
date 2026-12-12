/**
 * Annuaire (collection contacts) : locataires, résidences, gestionnaires, fournisseurs, BPU.
 * Lecture pour tous les comptes connectés (règles Firestore), écriture admin / secrétaire.
 */
import { collection, type DocumentData, onSnapshot, type QueryDocumentSnapshot, type Unsubscribe } from 'firebase/firestore';

import { sortContacts } from '@/lib/annuaire';
import type { Contact } from '@/types/models';

import { db } from './firebase';
import type { ErrorCallback } from './workOrders';

export const CONTACTS = 'contacts';

export function contactFromSnapshot(snap: QueryDocumentSnapshot<DocumentData>): Contact {
  return { tels: [], codes: [], docs: [], ...(snap.data() as Partial<Contact>), id: snap.id } as Contact;
}

/** Tout l'annuaire, trié par nom (temps réel). */
export function subscribeContacts(cb: (contacts: Contact[]) => void, onError?: ErrorCallback): Unsubscribe {
  return onSnapshot(
    collection(db, CONTACTS),
    (snap) => cb(sortContacts(snap.docs.map(contactFromSnapshot))),
    (e) => onError?.(e),
  );
}
