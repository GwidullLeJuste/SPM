/**
 * Utilisateurs (collection users) et Cloud Functions d'administration.
 * Note règles Firestore : un ouvrier ne peut lire que sa propre fiche ;
 * subscribeUsers est réservé à l'admin et aux secrétaires.
 */
import {
  appelAvecDelai,
  DELAI_SERVEUR_MS,
  MESSAGE_DELAI,
  MESSAGE_HORS_LIGNE,
} from "@/lib/appel-serveur";
import { normaliserUtilisateur } from "@/lib/donnees-sures";
import { enLigne } from "@/lib/hors-ligne/reseau";
import {
  collection,
  doc,
  type DocumentData,
  type DocumentSnapshot,
  type FirestoreError,
  onSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
  updateDoc,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";

import {
  type AffichageCompte,
  type AppUser,
  FUNCTIONS,
  type InviteRequest,
  type UpdateUserRequest,
} from "@/types/models";

import { db, functions } from "./firebase";
import type { ErrorCallback } from "./workOrders";

const USERS = "users";

function userFromSnapshot(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): AppUser {
  return normaliserUtilisateur(snap.data(), snap.id);
}

const byName = (a: AppUser, b: AppUser) =>
  (a.displayName || a.email).localeCompare(b.displayName || b.email, "fr", {
    sensitivity: "base",
  });

/** Tous les utilisateurs, triés par nom (admin / secrétaire). */
export function subscribeUsers(
  cb: (users: AppUser[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    collection(db, USERS),
    (snap) => cb(snap.docs.map(userFromSnapshot).sort(byName)),
    (e: FirestoreError) => onError?.(e),
  );
}

/** Traduit les erreurs des Cloud Functions en messages français. */
function callableErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const message = (e as { message?: string })?.message ?? "";
  switch (code.replace(/^functions\//, "")) {
    case "unauthenticated":
      return "Session expirée : veuillez vous reconnecter.";
    case "permission-denied":
      return "Vous n'avez pas les droits pour cette action.";
    case "already-exists":
      return "Un compte existe déjà avec cette adresse e-mail.";
    case "invalid-argument":
      return message || "Informations invalides.";
    case "not-found":
      return message || "Élément introuvable.";
    case "hors-ligne":
      return MESSAGE_HORS_LIGNE;
    case "deadline-exceeded":
      return MESSAGE_DELAI;
    case "unavailable":
      return "Serveur injoignable : vérifiez la connexion internet et réessayez.";
    case "resource-exhausted":
      return "Trop de demandes : réessayez dans quelques minutes.";
    default:
      return message && !/^internal$/i.test(message)
        ? message
        : "Une erreur est survenue. Réessayez.";
  }
}

/**
 * Appelle une fonction du serveur : refus immédiat sans réseau, 15 s au plus sinon
 * (lib/appel-serveur), erreur traduite en français.
 */
export async function appelServeur<Req, Res>(
  name: string,
  data: Req,
): Promise<Res> {
  try {
    const res = await appelAvecDelai(
      () =>
        httpsCallable<Req, Res>(functions, name, {
          timeout: DELAI_SERVEUR_MS,
        })(data),
      { enLigne },
    );
    return res.data;
  } catch (e) {
    throw new Error(callableErrorMessage(e), { cause: e });
  }
}

/** Invite un utilisateur (création du compte + e-mail pour choisir son mot de passe). */
export function inviteUser(req: InviteRequest): Promise<{ uid: string }> {
  return appelServeur<InviteRequest, { uid: string }>(FUNCTIONS.inviteUser, req);
}

/** Modifie rôle, activation, nom, téléphone ou couleur d'un utilisateur. */
export function updateUser(req: UpdateUserRequest): Promise<{ ok: true }> {
  return appelServeur<UpdateUserRequest, { ok: true }>(FUNCTIONS.updateUser, req);
}

/** Apparence de l'appli (verre, fond) enregistrée sur le compte : la même partout. */
export async function setMonAffichage(
  uid: string,
  affichage: AffichageCompte,
): Promise<void> {
  await updateDoc(doc(db, USERS, uid), { affichage });
}

/** Chacun choisit sa propre couleur (autorisé par les règles : seul le champ color change). */
export async function setMaCouleur(uid: string, color: string): Promise<void> {
  await updateDoc(doc(db, USERS, uid), { color: color.toUpperCase() });
}

/** Renvoie l'e-mail d'invitation. */
export function resendInvite(uid: string): Promise<{ ok: true }> {
  return appelServeur<{ uid: string }, { ok: true }>(FUNCTIONS.resendInvite, { uid });
}
