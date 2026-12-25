/**
 * File des envois (téléphone) : chaque modification est gardée sur le téléphone puis
 * envoyée ; sans réseau, elle attend et part toute seule au retour du réseau, même si
 * l'application a été fermée entre-temps. Les photos attendent dans le dossier privé de
 * l'application. Sur ordinateur, les modifications partent directement (rien n'est gardé).
 */
import type { Report } from "@/types/models";
import {
  collection,
  deleteDoc,
  doc,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { getMetadata, ref, uploadBytes } from "firebase/storage";
import { useSyncExternalStore } from "react";

import {
  champsChanges,
  choisir,
  egal,
  libelles,
  resoudre,
  sansDependants,
} from "@/lib/conflits";
import {
  adopterAnciennes,
  doitAttendre,
  erreurDefinitive,
  memeValeur,
  opsDe,
  verifiee,
  type Donnees,
  type Op,
  type OpDoc,
  type OpFichier,
} from "@/lib/hors-ligne/logique";
import { enLigne, surChangementReseau } from "@/lib/hors-ligne/reseau";
import {
  ecrire,
  effacerTout,
  fichierLocal,
  garderFichier,
  lire,
  stockageDisponible,
  supprimerFichier,
} from "@/lib/hors-ligne/stockage";
import { suiteValidation } from "@/lib/historique-attestation";
import { avecPrix, prixDesLignes, sansPrix } from "@/lib/prix";
import { showToast } from "@/lib/toast";

import { auth, db, storage } from "./firebase";
import { PRIX, prixDuSnap, voitPrix } from "./prix";

const CLE = "file-envoi";
/** Modifications refusées par le serveur : gardées sur le téléphone pour ne rien perdre */
const CLE_REFUS = "file-refusee";
let refusees: OpDoc[] = [];

let ops: Op[] = [];
let charge: Promise<void> | null = null;
const lances = new Set<string>(); // opérations déjà confiées à Firestore dans cette session
const abonnes = new Set<() => void>();
let vidage: Promise<void> | null = null;
let relance: ReturnType<typeof setTimeout> | null = null;

const nouvelId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Compte connecté maintenant (chaque envoi part avec le compte qui l'a fait) */
const uidActuel = () => auth.currentUser?.uid ?? null;

/**
 * Compte resté connecté au démarrage de l'appli (session rouverte) : les envois d'avant
 * cette version, sans compte noté, sont les siens (voir adopterAnciennes).
 */
const uidAuDemarrage: Promise<string | null> = stockageDisponible
  ? auth
      .authStateReady()
      .then(() => auth.currentUser?.uid ?? null)
      .catch(() => null)
  : Promise.resolve(null);

/** Filtre par compte, gardé tant que la liste et le compte ne changent pas (même tableau). */
function memoParCompte<T extends Op>(): (liste: readonly T[]) => readonly T[] {
  let src: readonly T[] | null = null;
  let qui: string | null = null;
  let res: readonly T[] = [];
  return (liste) => {
    const uid = uidActuel();
    if (liste !== src || uid !== qui) {
      src = liste;
      qui = uid;
      res = opsDe(liste, uid);
    }
    return res;
  };
}
const mesOps = memoParCompte<Op>();
const mesRefusees = memoParCompte<OpDoc>();

function changer(next: Op[]) {
  ops = next;
  void ecrire(CLE, ops);
  abonnes.forEach((f) => f());
}

function retirer(id: string) {
  changer(ops.filter((o) => o.id !== id));
}

function garderRefusee(op: OpDoc) {
  if (op.type === "delete" || !op.data) return;
  // Rien n'est jeté sans le dire : la liste complète est dans « Modifications refusées »
  refusees = [...refusees.filter((o) => o.id !== op.id), op];
  void ecrire(CLE_REFUS, refusees);
  abonnes.forEach((f) => f());
}

function echec(op: Op, fichierAbsent = false) {
  if (op.type !== "fichier") garderRefusee(op);
  showToast(
    op.type === "fichier"
      ? fichierAbsent
        ? "Une photo en attente n'est plus sur ce téléphone : elle n'a pas pu être envoyée. Les autres envois continuent."
        : "Une photo n'a pas pu être envoyée (droits ou fichier refusé)."
      : "Une modification n'a pas pu être enregistrée sur le serveur (droits ou données refusées). Elle reste gardée sur ce téléphone (Réglages › Changements pas enregistrés).",
  );
}

/** Attestation ou devis (« reports/abc ») : ses prix sont rangés à part (lib/prix) */
const estDocument = (chemin: string) => /^reports\/[^/]+$/.test(chemin);

/**
 * Mise à jour vérifiée sur le serveur (transaction) : les champs changés ailleurs depuis
 * que la personne a ouvert la fiche ne sont pas écrasés ; sa version de ces champs est
 * gardée dans l'historique du document.
 */
/** Champs que suiteValidation décide à la validation d'une attestation */
const CLES_SUITE = ["contenuPar", "versionValidee", "revision", "aRenvoyer"];

async function executerAvecGarde(op: OpDoc): Promise<void> {
  const r = doc(db, op.chemin);
  const document = estDocument(op.chemin);
  const bureau = document && (await voitPrix());
  // Technicien : aucun prix, ni comparé ni envoyé
  const vue = (d: Donnees) => (document && !bureau ? sansPrix(d) : d);
  const garde = vue(op.garde ?? {});
  const champs = Object.keys(garde);
  const conflits = await runTransaction(db, async (tx) => {
    const snap = await tx.get(r);
    if (!snap.exists())
      throw Object.assign(new Error("Document introuvable."), {
        code: "not-found",
      });
    const brut = snap.data() as Donnees;
    const refPrix = bureau ? doc(db, PRIX, r.id) : null;
    const prix = refPrix ? prixDuSnap(await tx.get(refPrix)) : null;
    const serveur = bureau ? avecPrix(brut, prix) : vue(brut);
    // Suite d'une création : seulement si le document est bien celui créé ici
    if (
      op.condition &&
      !Object.entries(op.condition).every(([k, v]) => egal(serveur[k], v))
    )
      return [];
    // Validation déjà arrivée (réponse perdue, envoi rejoué) : rien à refaire.
    // valideLe est unique à chaque appui sur « Valider ».
    if (op.validation && brut.valideLe === op.validation.le) return [];
    const data = vue(op.data ?? {});
    // Champs gardés mais pas modifiés ici : rien à écrire pour eux
    const ici = champsChanges(garde, choisir(data, champs));
    const { aEcrire, conflits } = resoudre(
      garde,
      choisir(data, ici),
      serveur,
      op.fusion,
    );
    const reste = Object.fromEntries(
      Object.entries(data).filter(([k]) => !champs.includes(k)),
    );
    // Validation : suite (auteur, version, révision, à renvoyer) décidée ici seulement,
    // d'après le document du serveur. Celle calculée sur le téléphone a pu être faite
    // sur une fiche pas à jour.
    const brouillonEcrit = { ...sansDependants(reste, conflits), ...aEcrire };
    if (op.validation) for (const k of CLES_SUITE) delete brouillonEcrit[k];
    const ecrit = {
      ...brouillonEcrit,
      ...(op.validation
        ? suiteValidation(brut as unknown as Report, op.validation)
        : {}),
    };
    tx.update(r, document ? sansPrix(ecrit) : ecrit);
    if (refPrix && Array.isArray(ecrit.lignes))
      tx.set(refPrix, {
        prix: prixDesLignes(ecrit.lignes, { lignes: brut.lignes, prix }),
        createdAt: brut.createdAt ?? 0,
      });
    if (op.validation) {
      const { id: _id, ...valide } = { ...serveur, ...ecrit };
      void _id;
      tx.set(doc(db, op.chemin, "versions", String(ecrit.versionValidee)), {
        reportId: r.id,
        data: valide,
        motif: "validation",
        savedAt: op.validation.le,
        savedBy: op.validation.uid,
        savedByNom: op.validation.nom,
      });
    }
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

export type IssueCreation =
  | { etat: "cree" }
  /** `chemin` : le document déjà là (peut avoir l'id d'une version d'avant) */
  | { etat: "existait"; chemin: string }
  | { etat: "inconnu" };
/** Résultat des créations sans écrasement de cette session (chemin → créé ici ou non) */
const creations = new Map<string, IssueCreation>();
const attenteCreation = new Map<string, Set<(i: IssueCreation) => void>>();

/**
 * Création sans écrasement : si quelqu'un a déjà créé ce document (ou l'un des `aussi`,
 * même document sous un autre id), rien n'est écrit.
 */
async function creerSiAbsent(op: OpDoc): Promise<void> {
  const r = doc(db, op.chemin);
  const existant = await runTransaction(db, async (tx) => {
    if ((await tx.get(r)).exists()) return op.chemin;
    for (const { chemin, si } of op.aussi ?? []) {
      const d = await tx.get(doc(db, chemin));
      const v = d.data() as Donnees | undefined;
      if (v && Object.entries(si).every(([k, x]) => memeValeur(v[k], x)))
        return chemin;
    }
    tx.set(r, op.data ?? {});
    return null;
  });
  const existait = existant !== null;
  const issue: IssueCreation = existait
    ? { etat: "existait", chemin: existant }
    : { etat: "cree" };
  creations.set(op.chemin, issue);
  const attente = attenteCreation.get(op.chemin);
  attenteCreation.delete(op.chemin);
  attente?.forEach((f) => f(issue));
  // Écran qui attend la réponse : c'est lui qui prévient la personne
  if (existait && !attente?.size)
    showToast(
      "Ce bon existait déjà (créé par quelqu'un d'autre) : rien n'a été écrasé, c'est le sien qui reste.",
    );
}

/**
 * Création demandée par ce téléphone (`nouveau`) : faite ici, ou le document existait déjà.
 * « inconnu » si la réponse n'arrive pas dans le délai (sans réseau : décidé à l'envoi).
 */
export function issueCreation(
  chemin: string,
  ms: number,
): Promise<IssueCreation> {
  const connue = creations.get(chemin);
  if (connue) return Promise.resolve(connue);
  return new Promise((resolve) => {
    const fin = (i: IssueCreation) => {
      clearTimeout(t);
      attenteCreation.get(chemin)?.delete(fin);
      resolve(i);
    };
    const t = setTimeout(() => fin({ etat: "inconnu" }), ms);
    const set = attenteCreation.get(chemin) ?? new Set();
    set.add(fin);
    attenteCreation.set(chemin, set);
  });
}

async function executerDoc(op: OpDoc): Promise<void> {
  const r = doc(db, op.chemin);
  if (op.type === "set" && op.nouveau) {
    await creerSiAbsent(op);
    return;
  }
  if (op.type === "update" && verifiee(op)) {
    await executerAvecGarde(op);
    return;
  }
  if (op.type === "set" && estDocument(op.chemin)) {
    const data = op.data ?? {};
    const lot = writeBatch(db);
    lot.set(r, sansPrix(data));
    if (Array.isArray(data.lignes) && data.lignes.length && (await voitPrix()))
      lot.set(doc(db, PRIX, r.id), {
        prix: prixDesLignes(data.lignes),
        createdAt: data.createdAt ?? 0,
      });
    await lot.commit();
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
  // Seulement avec le compte qui l'a faite (jamais avec le jeton de quelqu'un d'autre)
  const uid = uidActuel();
  if (!uid || op.uid !== uid) return;
  // Une op attend qu'une création / mise à jour vérifiée du même document, plus ancienne,
  // soit arrivée au serveur (sinon elle arriverait avant la création : not-found, perdue).
  // Elle partira quand celle-ci sera finie (relancerSuite).
  if (doitAttendre(opsDe(ops, uid), op)) return;
  lances.add(op.id);
  const transaction = verifiee(op);
  const envoi = transaction
    ? (suiteVerifiee = suiteVerifiee
        .catch(() => undefined)
        .then(() => executerDoc(op)))
    : executerDoc(op);
  envoi.then(
    () => {
      retirer(op.id);
      relancerSuite(op.chemin);
    },
    (e: { code?: string }) => {
      const essais = (op.essais ?? 0) + 1;
      if (erreurDefinitive(e?.code, { transaction, essais })) {
        retirer(op.id);
        echec(op);
        relancerSuite(op.chemin);
        return;
      }
      lances.delete(op.id); // réessayée au prochain passage
      if (transaction && e?.code === "failed-precondition")
        changer(ops.map((o) => (o.id === op.id ? { ...o, essais } : o)));
    },
  );
}

/** Lance les opérations du même document qui attendaient celle qui vient de finir. */
function relancerSuite(chemin: string) {
  for (const o of ops)
    if (o.type !== "fichier" && (o.chemin === chemin || o.apres === chemin))
      lancerDoc(o);
}

/** Ce fichier est déjà sur le serveur, envoyé par ce compte (même taille : pas un autre du même nom) */
async function dejaEnvoye(op: OpFichier, taille: number): Promise<boolean> {
  const m = await getMetadata(ref(storage, op.chemin)).catch(() => null);
  return (
    !!m &&
    m.size === taille &&
    m.customMetadata?.uploadedBy === auth.currentUser?.uid
  );
}

async function envoyerFichier(op: OpFichier): Promise<boolean> {
  const local = fichierLocal(op.local);
  if (!local) {
    // Fichier disparu du téléphone : définitif, signalé, et la suite de la file continue
    retirer(op.id);
    echec(op, true);
    return true;
  }
  let taille = -1;
  try {
    const blob = await (await fetch(local)).blob();
    taille = blob.size;
    await uploadBytes(ref(storage, op.chemin), blob, {
      contentType: op.contentType,
      customMetadata: { uploadedBy: auth.currentUser?.uid ?? "" },
    });
    retirer(op.id);
    supprimerFichier(local);
    return true;
  } catch (e) {
    // Déjà arrivé (réponse perdue), document validé depuis : le serveur refuse le 2e envoi, rien à refaire
    if (
      (e as { code?: string })?.code === "storage/unauthorized" &&
      (await dejaEnvoye(op, taille))
    ) {
      retirer(op.id);
      supprimerFichier(local);
      return true;
    }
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
    // Seulement les envois du compte connecté ; ceux d'un autre compte restent de côté
    for (const op of opsDe(ops, uidActuel())) {
      if (op.type !== "fichier") {
        lancerDoc(op);
        continue;
      }
      if (!enLigne() || !auth.currentUser || op.uid !== auth.currentUser.uid)
        break;
      if (!(await envoyerFichier(op))) break;
    }
  })().finally(() => {
    vidage = null;
    if (relance) clearTimeout(relance);
    relance = opsDe(ops, uidActuel()).length
      ? setTimeout(() => void vider(), 60_000)
      : null;
  });
  return vidage;
}

/** Charge la file gardée sur le téléphone (au démarrage). */
function initialiser(): Promise<void> {
  charge ??= Promise.all([
    lire<OpDoc[]>(CLE_REFUS),
    lire<Op[]>(CLE),
    uidAuDemarrage,
  ]).then(([r, l, uid0]) => {
    if (r?.length) refusees = adopterAnciennes(r, uid0);
    if (l?.length) {
      const gardees = adopterAnciennes(l, uid0);
      ops = [...gardees, ...ops.filter((o) => !l.some((x) => x.id === o.id))];
      if (gardees.some((o, i) => o !== l[i])) void ecrire(CLE, ops);
    }
    if (r?.length || l?.length) abonnes.forEach((f) => f());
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
  nouveau?: boolean;
  aussi?: OpDoc["aussi"];
  prix?: boolean;
  condition?: Donnees;
  apres?: string;
  fusion?: string[];
  validation?: OpDoc["validation"];
}): Promise<void> {
  if (!stockageDisponible) {
    await executerDoc({ ...o, id: "", cree: 0 });
    return;
  }
  await initialiser();
  const op: OpDoc = {
    ...o,
    id: nouvelId(),
    cree: Date.now(),
    uid: auth.currentUser?.uid,
  };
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
    {
      id,
      cree: Date.now(),
      type: "fichier",
      chemin,
      local,
      contentType,
      uid: auth.currentUser?.uid,
    },
  ]);
  void vider();
  return chemin;
}

/** Copie locale d'un fichier pas encore envoyé (pour l'afficher), sinon null. */
export function fichierEnAttente(chemin: string): string | null {
  const op = mesOps(ops).find(
    (o): o is OpFichier => o.type === "fichier" && o.chemin === chemin,
  );
  return op ? fichierLocal(op.local) : null;
}

/** Modifications pas encore envoyées du compte connecté */
export const opsEnAttente = (): readonly Op[] => mesOps(ops);

function abonner(f: () => void) {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Nombre de modifications pas encore envoyées */
export function useEnAttente(): number {
  return useSyncExternalStore(
    abonner,
    () => mesOps(ops).length,
    () => 0,
  );
}

export const surChangementFile = abonner;

/**
 * Modifications refusées par le serveur, du compte connecté : pour un document
 * (« reports/abc »), ou toutes (sans chemin).
 */
export function useRefusees(chemin?: string): readonly OpDoc[] {
  if (stockageDisponible) void initialiser();
  const tout = useSyncExternalStore(
    abonner,
    () => mesRefusees(refusees),
    () => VIDE,
  );
  return chemin === undefined ? tout : tout.filter((o) => o.chemin === chemin);
}
const VIDE: OpDoc[] = [];

/** Oublie une modification refusée (la personne l'a lue ou recopiée). */
export function oublierRefusee(id: string): void {
  refusees = refusees.filter((o) => o.id !== id);
  void ecrire(CLE_REFUS, refusees);
  abonnes.forEach((f) => f());
}

/** Renvoie une modification refusée (droits corrigés entre-temps). */
export function renvoyerRefusee(id: string): void {
  const op = refusees.find((o) => o.id === id);
  if (!op) return;
  oublierRefusee(id);
  const { id: _a, cree: _b, uid: _c, essais: _d, ...reste } = op;
  void _a;
  void _b;
  void _c;
  void _d;
  void ecrireDoc(reste);
}

/**
 * Déconnexion : efface tout ce qui est gardé sur le téléphone pour ce compte (`uid`).
 * Les envois pas encore faits d'un autre compte restent (ils partiront quand il se
 * reconnectera) ; sans `uid`, tout est effacé.
 */
export function oublierTout(uid?: string): void {
  const autres = <T extends Op>(l: readonly T[]) =>
    uid ? l.filter((o) => o.uid && o.uid !== uid) : [];
  ops = autres(ops);
  refusees = autres(refusees);
  lances.clear();
  charge = null;
  creations.clear();
  effacerTout(ops.flatMap((o) => (o.type === "fichier" ? [o.local] : [])));
  if (ops.length) void ecrire(CLE, ops);
  if (refusees.length) void ecrire(CLE_REFUS, refusees);
  abonnes.forEach((f) => f());
}
