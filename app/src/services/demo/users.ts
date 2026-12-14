/**
 * MODE DÉMO — remplace services/users.ts. Les Cloud Functions sont simulées :
 * l'invitation ajoute directement l'utilisateur (aucun e-mail n'est envoyé).
 */
import type { Unsubscribe } from "firebase/firestore";

import type {
  AffichageCompte,
  AppUser,
  InviteRequest,
  UpdateUserRequest,
} from "@/types/models";

import { auth } from "./firebase";
import { clone, delay, getState, mutate, newId, ready, watch } from "./store";
import type { ErrorCallback } from "./workOrders";

export const USERS = "users";

export function userFromSnapshot(snap: {
  id: string;
  data: () => Record<string, unknown> | undefined;
}): AppUser {
  return { active: true, ...(snap.data() ?? {}), uid: snap.id } as AppUser;
}

const byName = (a: AppUser, b: AppUser) =>
  (a.displayName || a.email).localeCompare(b.displayName || b.email, "fr", {
    sensitivity: "base",
  });

export function subscribeUsers(
  cb: (users: AppUser[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => Object.values(s.users).sort(byName), cb);
}

export function subscribeUser(
  uid: string,
  cb: (user: AppUser | null) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => s.users[uid] ?? null, cb);
}

export async function listOuvriers(): Promise<AppUser[]> {
  await ready;
  return clone(
    Object.values(getState().users)
      .filter((u) => u.role === "ouvrier" && u.active)
      .sort(byName),
  );
}

export function callableErrorMessage(e: unknown): string {
  const message = (e as { message?: string })?.message ?? "";
  return message || "Une erreur est survenue. Réessayez.";
}

const COLORS = [
  "#C2255C",
  "#5F3DC4",
  "#1971C2",
  "#E67700",
  "#2B8A3E",
  "#0B7285",
];

/** Démo : crée l'utilisateur tout de suite (actif) au lieu d'envoyer un e-mail. */
export async function inviteUser(req: InviteRequest): Promise<{ uid: string }> {
  await delay(400);
  const email = req.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new Error("Adresse e-mail invalide.");
  if (!req.displayName.trim()) throw new Error("Saisissez le nom.");
  const uid = newId("user");
  await mutate((s) => {
    if (Object.values(s.users).some((u) => u.email.toLowerCase() === email)) {
      throw new Error("Un compte existe déjà avec cette adresse e-mail.");
    }
    s.users[uid] = {
      uid,
      email,
      displayName: req.displayName.trim(),
      role: req.role,
      ...(req.phone ? { phone: req.phone } : {}),
      color: COLORS[Object.keys(s.users).length % COLORS.length],
      active: true,
      createdAt: Date.now(),
      ...(auth.currentUser ? { invitedBy: auth.currentUser.uid } : {}),
    };
  });
  return { uid };
}

export async function updateUser(
  req: UpdateUserRequest,
): Promise<{ ok: true }> {
  await delay(300);
  await mutate((s) => {
    const cur = s.users[req.uid];
    if (!cur) throw new Error("Élément introuvable.");
    const { uid: _uid, ...patch } = req;
    s.users[req.uid] = {
      ...cur,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ),
    };
  });
  return { ok: true };
}

export async function setMonAffichage(
  uid: string,
  affichage: AffichageCompte,
): Promise<void> {
  await mutate((s) => {
    const cur = s.users[uid];
    if (cur) s.users[uid] = { ...cur, affichage };
  });
}

/** Démo : aucun e-mail n'est envoyé. */
export async function setMaCouleur(uid: string, color: string): Promise<void> {
  await updateUser({ uid, color: color.toUpperCase() });
}

export async function resendInvite(uid: string): Promise<{ ok: true }> {
  await delay(300);
  await ready;
  if (!getState().users[uid]) throw new Error("Élément introuvable.");
  return { ok: true };
}
