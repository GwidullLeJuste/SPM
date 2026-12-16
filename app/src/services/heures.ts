/**
 * Heures de travail — collection heures/{uid}_{lundi} (une semaine par document).
 * Le technicien remplit et signe ses semaines ; patron et secrétaires lisent tout, valident
 * ou rouvrent. Le fichier Excel de chaque technicien (Storage heures/{uid}/…) est refait par
 * le serveur à chaque changement (fonction decompteHeures).
 */
import {
  collection,
  type FirestoreError,
  getDocs,
  onSnapshot,
  query,
  type QueryConstraint,
  type Unsubscribe,
  where,
} from "firebase/firestore";

import { idSemaine } from "@/lib/heures";
import type { JourHeures, SemaineHeures } from "@/types/models";

import { db } from "./firebase";
import { ecrireDoc } from "./file-envoi";
import { type ErrorCallback, requireUid, stripUndefined } from "./workOrders";

export const HEURES = "heures";

/** Chemin Storage du décompte Excel d'un technicien (exercice octobre `debut` → septembre) */
export function cheminDecompte(uid: string, debut: number): string {
  return `heures/${uid}/decompte-${debut}-${debut + 1}.xlsx`;
}

/** Semaines dont le lundi est entre `du` et `au` ; d'un technicien, ou de tous (bureau). */
export function subscribeSemaines(
  uid: string | null,
  du: string,
  au: string,
  cb: (semaines: SemaineHeures[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  const c: QueryConstraint[] = [
    where("lundi", ">=", du),
    where("lundi", "<=", au),
  ];
  if (uid) c.unshift(where("uid", "==", uid));
  return onSnapshot(
    query(collection(db, HEURES), ...c),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({
            ...(d.data() as Omit<SemaineHeures, "id">),
            id: d.id,
          }))
          .sort((a, b) => a.lundi.localeCompare(b.lundi)),
      ),
    (e: FirestoreError) => onError?.(e),
  );
}

/** Lecture ponctuelle (export) */
export async function getSemaines(
  uid: string,
  du: string,
  au: string,
): Promise<SemaineHeures[]> {
  const snap = await getDocs(
    query(
      collection(db, HEURES),
      where("uid", "==", uid),
      where("lundi", ">=", du),
      where("lundi", "<=", au),
    ),
  );
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<SemaineHeures, "id">),
    id: d.id,
  }));
}

/** Enregistre les jours d'une semaine (le document entier, encore en brouillon). */
export async function enregistrerSemaine(
  lundi: string,
  jours: Record<string, JourHeures>,
  avant: SemaineHeures | null,
): Promise<void> {
  const uid = requireUid();
  const now = Date.now();
  await ecrireDoc({
    type: "set",
    chemin: `${HEURES}/${idSemaine(uid, lundi)}`,
    data: stripUndefined({
      uid,
      lundi,
      jours,
      statut: "brouillon",
      signature: null,
      signeLe: null,
      validePar: null,
      valideLe: null,
      createdAt: avant?.createdAt ?? now,
      updatedAt: now,
    }),
  });
}

/** Signe la semaine : elle ne bouge plus (sauf si le bureau la rouvre). */
export async function signerSemaine(
  lundi: string,
  jours: Record<string, JourHeures>,
  signature: string,
  avant: SemaineHeures | null,
): Promise<void> {
  const uid = requireUid();
  const now = Date.now();
  await ecrireDoc({
    type: "set",
    chemin: `${HEURES}/${idSemaine(uid, lundi)}`,
    data: {
      uid,
      lundi,
      jours,
      statut: "signee",
      signature,
      signeLe: now,
      validePar: null,
      valideLe: null,
      createdAt: avant?.createdAt ?? now,
      updatedAt: now,
    },
  });
}

/** Bureau : valide une semaine signée, ou la rouvre pour que le technicien la corrige. */
export async function changerStatutSemaine(
  id: string,
  statut: "validee" | "brouillon",
): Promise<void> {
  const par = requireUid();
  const now = Date.now();
  await ecrireDoc({
    type: "update",
    chemin: `${HEURES}/${id}`,
    data:
      statut === "validee"
        ? { statut, validePar: par, valideLe: now, updatedAt: now }
        : { statut, validePar: null, valideLe: null, updatedAt: now },
  });
}
