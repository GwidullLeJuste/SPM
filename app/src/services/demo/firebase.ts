/**
 * MODE DÉMO — remplace services/firebase.ts : le SDK Firebase n'est PAS initialisé.
 * Objets inertes portant les mêmes noms ; `auth.currentUser` reflète la session démo.
 */
import type { User as FirebaseUser } from "firebase/auth";

import { DEMO_UIDS } from "./seed";
import { getState } from "./store";

export const app = { name: "[DEMO]", options: {} };

/** Faux utilisateur Firebase (seuls uid / email / displayName sont utilisés par l'app). */
export function fakeFirebaseUser(uid: string): FirebaseUser {
  const u = getState().users[uid];
  return {
    uid,
    email: u?.email ?? null,
    displayName: u?.displayName ?? null,
    emailVerified: true,
    isAnonymous: false,
    providerId: "demo",
    getIdToken: async () => "demo-token",
    getIdTokenResult: async () => ({ claims: { role: u?.role } }),
    reload: async () => undefined,
  } as unknown as FirebaseUser;
}

export const auth = {
  languageCode: "fr" as string | null,
  get currentUser(): FirebaseUser | null {
    const uid = getState().sessionUid;
    return uid ? fakeFirebaseUser(uid) : null;
  },
};

export const db = { type: "demo-firestore" };
export const storage = { type: "demo-storage" };
export const functions = { type: "demo-functions", region: "europe-west1" };

export { DEMO_UIDS };
