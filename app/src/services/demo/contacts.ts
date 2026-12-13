/**
 * MODE DÉMO — remplace services/contacts.ts.
 * Si la démo est servie avec un fichier annuaire/annuaire.json (ancien « Annuaire SPM »,
 * jamais dans le dépôt), c'est lui qui remplit l'annuaire ; sinon les fiches inventées.
 */
import type { Unsubscribe } from "firebase/firestore";

import { fromLegacy, type LegacyEntry, sortContacts } from "@/lib/annuaire";
import type { ContactPatch, NewContact } from "@/lib/annuaireSync";
import type { Contact } from "@/types/models";

import { mutate, newId, watch } from "./store";
import type { ErrorCallback } from "./workOrders";

export const CONTACTS = "contacts";

const base = () => (globalThis as { __B?: string }).__B ?? "/";

let realPromise: Promise<Contact[] | null> | null = null;
function loadReal(): Promise<Contact[] | null> {
  realPromise ??= fetch(`${base()}annuaire/annuaire.json`)
    .then((r) =>
      r.ok && /json/.test(r.headers.get("content-type") ?? "json")
        ? r.json()
        : null,
    )
    .then((data: LegacyEntry[] | null) =>
      Array.isArray(data) && data.length
        ? sortContacts(fromLegacy(data, "annuaire/"))
        : null,
    )
    .catch(() => null);
  return realPromise;
}

/**
 * Fiches ajoutées ou modifiées dans la démo (id « auto-… » ou fiche de l'annuaire chargé) :
 * gardées dans l'état de la démo, appliquées par-dessus l'annuaire chargé.
 */
export function subscribeContacts(
  cb: (contacts: Contact[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  let active = true;
  let stop: (() => void) | null = null;
  loadReal().then((real) => {
    if (!active) return;
    if (real) {
      const ids = new Set(real.map((c) => c.id));
      stop = watch((s) => {
        const edits = Object.values(s.contacts).filter(
          (c) => c.id.startsWith("auto-") || ids.has(c.id),
        );
        const byId = new Map(real.map((c) => [c.id, c]));
        edits.forEach((c) => byId.set(c.id, c));
        return sortContacts([...byId.values()]);
      }, cb);
    } else stop = watch((s) => sortContacts(Object.values(s.contacts)), cb);
  });
  return () => {
    active = false;
    stop?.();
  };
}

export async function createContact(data: NewContact): Promise<string> {
  const id = newId("auto");
  const now = Date.now();
  await mutate((s) => {
    s.contacts[id] = {
      createdBy: s.sessionUid ?? undefined,
      ...data,
      id,
      createdAt: now,
      updatedAt: now,
    };
  });
  return id;
}

export async function updateContact(
  id: string,
  patch: ContactPatch,
): Promise<void> {
  const real = await loadReal();
  await mutate((s) => {
    const base = s.contacts[id] ?? real?.find((c) => c.id === id);
    if (!base) throw new Error("Fiche introuvable dans l’annuaire.");
    s.contacts[id] = { ...base, ...patch, updatedAt: Date.now() };
  });
}
