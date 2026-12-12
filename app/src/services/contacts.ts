/**
 * Annuaire (collection contacts) : locataires, résidences, gestionnaires, fournisseurs, BPU.
 * Lecture pour tous les comptes connectés (règles Firestore), écriture admin / secrétaire.
 */
import { addDoc, collection, doc, type DocumentData, onSnapshot, type QueryDocumentSnapshot, type Unsubscribe, updateDoc } from 'firebase/firestore';

import { sortContacts } from '@/lib/annuaire';
import type { ContactPatch, NewContact } from '@/lib/annuaireSync';
import type { Contact } from '@/types/models';

import { auth, db } from './firebase';
import { type ErrorCallback, stripUndefined } from './workOrders';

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

/** Nouvelle fiche (ex. résidence ajoutée depuis un bon). */
export async function createContact(data: NewContact): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(collection(db, CONTACTS), stripUndefined({ createdBy: auth.currentUser?.uid, ...data, createdAt: now, updatedAt: now }));
  return ref.id;
}

export async function updateContact(id: string, patch: ContactPatch): Promise<void> {
  await updateDoc(doc(db, CONTACTS, id), stripUndefined({ ...patch, updatedAt: Date.now() }));
}
