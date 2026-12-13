/**
 * Numérotation des devis (document compteurs/devis : { prochain }).
 * Le numéro est donné dans une transaction : deux personnes qui créent un devis en même temps
 * ne reçoivent jamais le même. Le serveur refuse tout numéro qui ne vient pas du compteur.
 */
import { doc, getDoc, runTransaction, setDoc } from "firebase/firestore";

import { formatNumeroDevis } from "@/lib/numero-devis";

import { db } from "./firebase";

const COMPTEUR = () => doc(db, "compteurs", "devis");

/** Prochain numéro qui sera donné (null : pas encore réglé par le patron). */
export async function getProchainDevis(): Promise<number | null> {
  const snap = await getDoc(COMPTEUR());
  const n = snap.exists() ? (snap.data().prochain as unknown) : null;
  return typeof n === "number" ? n : null;
}

/** Patron : règle le prochain numéro. */
export async function setProchainDevis(n: number, uid: string): Promise<void> {
  await setDoc(COMPTEUR(), {
    prochain: n,
    updatedBy: uid,
    updatedAt: Date.now(),
  });
}

export class CompteurNonRegle extends Error {
  constructor() {
    super(
      "La numérotation des devis n'est pas encore réglée : le patron indique le prochain numéro dans Paramètres.",
    );
  }
}

/**
 * Donne son numéro à un devis qui n'en a pas (renvoie celui qu'il a déjà sinon).
 * Échoue sans réseau ou si le devis n'est pas encore arrivé sur le serveur : on réessaie plus tard.
 */
export async function attribuerNumeroDevis(
  reportId: string,
  uid: string,
): Promise<string> {
  return runTransaction(db, async (tx) => {
    const cRef = COMPTEUR();
    const rRef = doc(db, "reports", reportId);
    const c = await tx.get(cRef);
    const r = await tx.get(rRef);
    if (!r.exists()) throw new Error("Devis pas encore envoyé au serveur.");
    const deja = r.data().numeroDevis as string | undefined;
    if (deja?.trim()) return deja;
    const n = c.exists() ? (c.data().prochain as unknown) : null;
    if (typeof n !== "number") throw new CompteurNonRegle();
    const numero = formatNumeroDevis(n);
    tx.update(cRef, {
      prochain: n + 1,
      dernierDevis: reportId,
      updatedBy: uid,
      updatedAt: Date.now(),
    });
    tx.update(rRef, { numeroDevis: numero, numeroDevisN: n });
    return numero;
  });
}
