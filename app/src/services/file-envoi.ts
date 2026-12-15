/**
 * File des envois (téléphone) : chaque modification est gardée sur le téléphone puis
 * envoyée ; sans réseau, elle attend et part toute seule au retour du réseau, même si
 * l'application a été fermée entre-temps. Les photos attendent dans le dossier privé de
 * l'application. Sur ordinateur, les modifications partent directement (rien n'est gardé).
 */
import {
  collection,
  deleteDoc,
  doc,
  runTransaction,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";
import { useSyncExternalStore } from "react";

import {
  champsChanges,
  choisir,
  libelles,
  resoudre,
  sansDependants,
} from "@/lib/conflits";
import {
  erreurDefinitive,
  type Donnees,
  type Op,
  type OpDoc,
  type OpFichier,
} from "@/lib/hors-ligne/logique";
import { enLigne, surChangementReseau } from "@/lib/hors-ligne/reseau";
import {
  ecrire,
  effacerTout,
  garderFichier,
  lire,
  stockageDisponible,
  supprimerFichier,
} from "@/lib/hors-ligne/stockage";
import { showToast } from "@/lib/toast";

import { auth, db, storage } from "./firebase";

const CLE = "file-envoi";

let ops: Op[] = [];
let charge: Promise<void> | null = null;
const lances = new Set<string>(); // opérations déjà confiées à Firestore dans cette session
const abonnes = new Set<() => void>();
let vidage: Promise<void> | null = null;
let relance: ReturnType<typeof setTimeout> | null = null;

const nouvelId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function changer(next: Op[]) {
  ops = next;
  void ecrire(CLE, ops);
  abonnes.forEach((f) => f());
}

function retirer(id: string) {
  changer(ops.filter((o) => o.id !== id));
}

function echec(op: Op) {
  showToast(
    op.type === "fichier"
      ? "Une photo n'a pas pu être envoyée (droits ou fichier refusé)."
      : "Une modification n'a pas pu être enregistrée sur le serveur (droits ou données refusées).",
  );
}

/**
 * Mise à jour vérifiée sur le serveur (transaction) : les champs changés ailleurs depuis
 * que la personne a ouvert la fiche ne sont pas écrasés ; sa version de ces champs est
 * gardée dans l'historique du document.
 */
async function executerAvecGarde(
  op: OpDoc & { garde: Donnees },
): Promise<void> {
  const r = doc(db, op.chemin);
  const garde = op.garde;
  const champs = Object.keys(garde);
  const conflits = await runTransaction(db, async (tx) => {
    const snap = await tx.get(r);
    if (!snap.exists())
      throw Object.assign(new Error("Document introuvable."), {
        code: "not-found",
      });
    const serveur = snap.data() as Donnees;
    const data = op.data ?? {};
    // Champs gardés mais pas modifiés ici : rien à écrire pour eux
    const ici = champsChanges(garde, choisir(data, champs));
    const { aEcrire, conflits } = resoudre(garde, choisir(data, ici), serveur);
    const reste = Object.fromEntries(
      Object.entries(data).filter(([k]) => !champs.includes(k)),
    );
    tx.update(r, { ...sansDependants(reste, conflits), ...aEcrire });
    if (conflits.length && op.perdu) {
      const { id: _id, ...actuel } = serveur;
      void _id;
      tx.set(doc(collection(db, op.chemin, "versions")), {
        reportId: r.id,
        data: { ...actuel, ...choisir(data, conflits) },
        motif: "conflit",
        savedAt: Date.now(),
        savedBy: op.perdu.uid,
        savedByNom: op.perdu.nom,
      });
    }
    return conflits;
  });
  if (conflits.length)
    showToast(
      `Modifié par quelqu'un d'autre entre-temps (${libelles(conflits)}) : sa version est gardée${
        op.perdu ? ", la tienne est dans l'historique du document" : ""
      }.`,
    );
}

async function executerDoc(op: OpDoc): Promise<void> {
  const r = doc(db, op.chemin);
  if (op.type === "update" && op.garde && Object.keys(op.garde).length) {
    await executerAvecGarde({ ...op, garde: op.garde });
    return;
  }
  if (op.type === "delete") await deleteDoc(r);
  else if (op.type === "set")
    await setDoc(r, op.data ?? {}, op.merge ? { merge: true } : {});
  else await updateDoc(r, op.data ?? {});
}

/** Confie l'opération à Firestore (qui l'envoie dès que possible) ; retirée une fois reçue. */
// Mises à jour vérifiées : une à la fois, dans l'ordre (chacune part de la précédente)
let suiteVerifiee: Promise<unknown> = Promise.resolve();

function lancerDoc(op: OpDoc) {
  if (lances.has(op.id)) return;
  lances.add(op.id);
  const envoi = op.garde
    ? (suiteVerifiee = suiteVerifiee.catch(() => undefined).then(() => executerDoc(op)))
    : executerDoc(op);
  envoi.then(
    () => retirer(op.id),
    (e: { code?: string }) => {
      if (erreurDefinitive(e?.code)) {
        retirer(op.id);
        echec(op);
      } else lances.delete(op.id); // réessayée au prochain passage
    },
  );
}

async function envoyerFichier(op: OpFichier): Promise<boolean> {
  try {
    const blob = await (await fetch(op.local)).blob();
    await uploadBytes(ref(storage, op.chemin), blob, {
      contentType: op.contentType,
      customMetadata: { uploadedBy: auth.currentUser?.uid ?? "" },
    });
    retirer(op.id);
    supprimerFichier(op.local);
    return true;
  } catch (e) {
    if (erreurDefinitive((e as { code?: string })?.code)) {
      retirer(op.id);
      echec(op);
      return true;
    }
    return false;
  }
}

/** Envoie ce qui attend (dans l'ordre). Sans réseau, réessaie plus tard. */
export function vider(): Promise<void> {
  if (!stockageDisponible) return Promise.resolve();
  vidage ??= (async () => {
    await initialiser();
    for (const op of [...ops]) {
      if (op.type !== "fichier") {
        lancerDoc(op);
        continue;
      }
      if (!enLigne() || !auth.currentUser) break;
      if (!(await envoyerFichier(op))) break;
    }
  })().finally(() => {
    vidage = null;
    if (relance) clearTimeout(relance);
    relance = ops.length ? setTimeout(() => void vider(), 60_000) : null;
  });
  return vidage;
}

/** Charge la file gardée sur le téléphone (au démarrage). */
export function initialiser(): Promise<void> {
  charge ??= lire<Op[]>(CLE).then((l) => {
    if (l?.length) {
      ops = [...l, ...ops.filter((o) => !l.some((x) => x.id === o.id))];
      abonnes.forEach((f) => f());
    }
  });
  return charge;
}

if (stockageDisponible) {
  surChangementReseau(() => {
    if (enLigne()) void vider();
  });
}

/**
 * Écrit un document. Téléphone : gardé puis envoyé (rend la main tout de suite, même sans
 * réseau). Ordinateur : envoyé directement (attend la réponse du serveur).
 */
export async function ecrireDoc(o: {
  type: OpDoc["type"];
  chemin: string;
  data?: Donnees;
  merge?: boolean;
  garde?: Donnees;
  perdu?: OpDoc["perdu"];
}): Promise<void> {
  if (!stockageDisponible) {
    await executerDoc({ ...o, id: "", cree: 0 });
    return;
  }
  await initialiser();
  const op: OpDoc = { ...o, id: nouvelId(), cree: Date.now() };
  changer([...ops, op]);
  lancerDoc(op);
}

/**
 * Envoie un fichier (photo, ticket, PDF). Téléphone : copié dans le dossier privé, envoyé
 * dès que possible ; renvoie tout de suite son chemin. Ordinateur : envoyé directement.
 */
export async function envoyerFichierPlusTard(
  localUri: string,
  chemin: string,
  contentType: string,
): Promise<string> {
  if (!stockageDisponible) {
    const blob = await (await fetch(localUri)).blob();
    await uploadBytes(ref(storage, chemin), blob, {
      contentType,
      customMetadata: { uploadedBy: auth.currentUser?.uid ?? "" },
    });
    return chemin;
  }
  await initialiser();
  const id = nouvelId();
  const ext = /\.(\w+)$/.exec(chemin)?.[1] ?? "bin";
  const local = await garderFichier(localUri, `${id}.${ext}`);
  changer([
    ...ops,
    { id, cree: Date.now(), type: "fichier", chemin, local, contentType },
  ]);
  void vider();
  return chemin;
}

/** Copie locale d'un fichier pas encore envoyé (pour l'afficher), sinon null. */
export function fichierEnAttente(chemin: string): string | null {
  const op = ops.find(
    (o): o is OpFichier => o.type === "fichier" && o.chemin === chemin,
  );
  return op?.local ?? null;
}

export const opsEnAttente = (): readonly Op[] => ops;

function abonner(f: () => void) {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Nombre de modifications pas encore envoyées */
export function useEnAttente(): number {
  return useSyncExternalStore(
    abonner,
    () => ops.length,
    () => 0,
  );
}

export const surChangementFile = abonner;

/** Déconnexion : efface tout ce qui est gardé sur le téléphone. */
export function oublierTout(): void {
  ops = [];
  lances.clear();
  charge = null;
  effacerTout();
  abonnes.forEach((f) => f());
}
