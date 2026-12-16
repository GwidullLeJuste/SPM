/**
 * Mon compte : photo de profil, mot de passe, adresse mail ; et pour le patron, le mot de
 * passe temporaire d'un collègue qui a perdu le sien.
 * - Photo : users/{uid}/photo.jpg dans Storage (carrée, 256 px), adresse dans users/{uid}.photo.
 * - Mot de passe : l'ancien est retapé (sauf juste après la connexion avec un mot de passe
 *   temporaire), puis Firebase le remplace. Personne d'autre ne le voit jamais.
 * - Adresse mail : un lien de confirmation part à la nouvelle adresse ; elle ne change qu'une
 *   fois le lien ouvert, puis le serveur la recopie dans la fiche (majMonEmail).
 */
import {
  EmailAuthProvider,
  getIdTokenResult,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import { deleteField, doc, updateDoc } from "firebase/firestore";
import { deleteObject, ref } from "firebase/storage";
import { httpsCallable } from "firebase/functions";

import { FUNCTIONS } from "@/types/models";

import { AuthError, authErrorMessage } from "./auth";
import { auth, db, functions, storage } from "./firebase";
import { getDownloadUrl, uploadLocalFile } from "./uploads";
import { callableErrorMessage } from "./users";

export const cheminPhoto = (uid: string) => `users/${uid}/photo.jpg`;

function moi() {
  const u = auth.currentUser;
  if (!u?.email)
    throw new AuthError(
      "auth/no-current-user",
      "Session expirée : reconnectez-vous.",
    );
  return u;
}

async function retaper(motDePasse: string) {
  const u = moi();
  if (!motDePasse)
    throw new AuthError("auth/missing-password", "Saisissez votre mot de passe actuel.");
  try {
    await reauthenticateWithCredential(
      u,
      EmailAuthProvider.credential(u.email ?? "", motDePasse),
    );
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    if (code === "auth/wrong-password" || code === "auth/invalid-credential")
      throw new AuthError(code, "Mot de passe actuel incorrect.");
    throw new AuthError(code, authErrorMessage(e));
  }
}

/** Photo déjà recadrée et réduite (JPEG) : envoyée puis notée dans la fiche. */
export async function changerPhoto(uid: string, uriJpeg: string): Promise<void> {
  await uploadLocalFile(uriJpeg, cheminPhoto(uid), "image/jpeg");
  const url = await getDownloadUrl(cheminPhoto(uid));
  // « v » change à chaque envoi : les téléphones ne gardent pas l'ancienne en cache
  const photo = `${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`;
  await updateDoc(doc(db, "users", uid), { photo });
}

export async function retirerPhoto(uid: string): Promise<void> {
  await updateDoc(doc(db, "users", uid), { photo: deleteField() });
  await deleteObject(ref(storage, cheminPhoto(uid))).catch(() => undefined);
}

/**
 * Nouveau mot de passe. `ancien` absent : mot de passe temporaire qu'on vient de taper à la
 * connexion (Firebase accepte sans le redemander).
 */
export async function changerMotDePasse(
  nouveau: string,
  ancien?: string,
  temporaire = false,
): Promise<void> {
  const u = moi();
  if (ancien !== undefined) await retaper(ancien);
  try {
    await updatePassword(u, nouveau);
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    if (code === "auth/weak-password")
      throw new AuthError(code, "Mot de passe trop simple : allongez-le.");
    if (code === "auth/requires-recent-login")
      throw new AuthError(
        code,
        "Pour votre sécurité, déconnectez-vous puis reconnectez-vous avant de changer le mot de passe.",
      );
    throw new AuthError(code, authErrorMessage(e));
  }
  if (temporaire) {
    try {
      await httpsCallable(functions, FUNCTIONS.motDePasseChoisi)({});
    } catch (e) {
      throw new Error(callableErrorMessage(e), { cause: e });
    }
  }
  await getIdTokenResult(u, true);
}

/** Envoie le lien de confirmation à la nouvelle adresse (le changement attend le clic). */
export async function changerEmail(
  nouvelle: string,
  motDePasse: string,
): Promise<void> {
  await retaper(motDePasse);
  try {
    await verifyBeforeUpdateEmail(moi(), nouvelle.trim().toLowerCase());
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    if (code === "auth/email-already-in-use")
      throw new AuthError(code, "Cette adresse est déjà utilisée par un autre compte.");
    if (code === "auth/invalid-new-email" || code === "auth/invalid-email")
      throw new AuthError(code, "Adresse e-mail invalide.");
    throw new AuthError(code, authErrorMessage(e));
  }
}

/** Adresse confirmée : la fiche users/{uid} reprend celle du compte (fait par le serveur). */
export async function synchroniserEmail(): Promise<void> {
  await httpsCallable(functions, FUNCTIONS.majMonEmail)({});
}

/** Patron : mot de passe temporaire pour un collègue, montré une seule fois. */
export async function donnerMotDePasseTemporaire(uid: string): Promise<string> {
  try {
    const r = await httpsCallable<{ uid: string }, { motDePasse: string }>(
      functions,
      FUNCTIONS.motDePasseTemporaire,
    )({ uid });
    return r.data.motDePasse;
  } catch (e) {
    throw new Error(callableErrorMessage(e), { cause: e });
  }
}
