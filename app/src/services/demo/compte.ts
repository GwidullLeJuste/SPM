/**
 * MODE DÉMO — remplace services/compte.ts : aucun vrai mot de passe ni mail. La photo est gardée
 * dans le navigateur (petite image en data URI dans la fiche).
 */

import { readLocalFile } from "./uploads";
import { delay, getState, mutate } from "./store";

export const cheminPhoto = (uid: string) => `users/${uid}/photo.jpg`;

function blobVersDataUri(b: Blob): Promise<string> {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(r.error);
    r.readAsDataURL(b);
  });
}

export async function changerPhoto(uid: string, uriJpeg: string): Promise<void> {
  const photo = uriJpeg.startsWith("data:")
    ? uriJpeg
    : await blobVersDataUri(await readLocalFile(uriJpeg));
  await mutate((s) => {
    if (s.users[uid]) s.users[uid].photo = photo;
  });
}

export async function retirerPhoto(uid: string): Promise<void> {
  await mutate((s) => {
    if (s.users[uid]) delete s.users[uid].photo;
  });
}

export async function changerMotDePasse(
  nouveau: string,
  ancien?: string,
  _temporaire = false,
): Promise<void> {
  if (ancien !== undefined && !ancien)
    throw new Error("Saisissez votre mot de passe actuel.");
  if (!nouveau) throw new Error("Saisissez le nouveau mot de passe.");
  await delay(300);
  const uid = getState().sessionUid;
  await mutate((s) => {
    if (uid && s.users[uid]) delete s.users[uid].mdpTemporaire;
  });
}

export async function changerEmail(nouvelle: string, motDePasse: string): Promise<void> {
  if (!motDePasse) throw new Error("Saisissez votre mot de passe actuel.");
  await delay(300);
  // Démo : pas de mail ; l'adresse change tout de suite
  const uid = getState().sessionUid;
  await mutate((s) => {
    if (uid && s.users[uid]) s.users[uid].email = nouvelle.trim().toLowerCase();
  });
}

export async function synchroniserEmail(): Promise<void> {}

/** Démo : le collègue devra changer ce mot de passe à sa prochaine connexion. */
export async function donnerMotDePasseTemporaire(uid: string): Promise<string> {
  await delay(400);
  if (uid === getState().sessionUid)
    throw new Error("Pour votre propre compte, changez votre mot de passe dans « Mon compte ».");
  await mutate((s) => {
    if (s.users[uid]) s.users[uid].mdpTemporaire = true;
  });
  return "K7PQ-M3XR";
}

