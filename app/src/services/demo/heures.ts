/** Démo : heures de travail, en mémoire (voir services/heures.ts). */
import type { Unsubscribe } from "firebase/firestore";

import { idSemaine } from "@/lib/heures";
import type { JourHeures, SemaineHeures } from "@/types/models";

import { getState, mutate, watch } from "./store";
import { type ErrorCallback, requireUid } from "./workOrders";

export const HEURES = "heures";

export function cheminDecompte(uid: string, debut: number): string {
  return `heures/${uid}/decompte-${debut}-${debut + 1}.xlsx`;
}

const choisir = (
  s: SemaineHeures[],
  uid: string | null,
  du: string,
  au: string,
) =>
  s
    .filter((x) => (!uid || x.uid === uid) && x.lundi >= du && x.lundi <= au)
    .sort((a, b) => a.lundi.localeCompare(b.lundi));

export function subscribeSemaines(
  uid: string | null,
  du: string,
  au: string,
  cb: (semaines: SemaineHeures[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  return watch((s) => choisir(Object.values(s.heures ?? {}), uid, du, au), cb);
}

export async function getSemaines(
  uid: string,
  du: string,
  au: string,
): Promise<SemaineHeures[]> {
  return choisir(Object.values(getState().heures ?? {}), uid, du, au);
}

async function ecrire(
  lundi: string,
  p: Partial<SemaineHeures> & { jours: Record<string, JourHeures> },
  avant: SemaineHeures | null,
): Promise<void> {
  const uid = requireUid();
  const id = idSemaine(uid, lundi);
  const now = Date.now();
  await mutate((s) => {
    s.heures = {
      ...(s.heures ?? {}),
      [id]: {
        id,
        uid,
        lundi,
        statut: "brouillon",
        signature: null,
        signeLe: null,
        validePar: null,
        valideLe: null,
        createdAt: avant?.createdAt ?? now,
        updatedAt: now,
        ...p,
      },
    };
  });
}

export async function enregistrerSemaine(
  lundi: string,
  jours: Record<string, JourHeures>,
  avant: SemaineHeures | null,
): Promise<void> {
  await ecrire(lundi, { jours }, avant);
}

export async function signerSemaine(
  lundi: string,
  jours: Record<string, JourHeures>,
  signature: string,
  avant: SemaineHeures | null,
): Promise<void> {
  await ecrire(
    lundi,
    { jours, statut: "signee", signature, signeLe: Date.now() },
    avant,
  );
}

export async function changerStatutSemaine(
  id: string,
  statut: "validee" | "brouillon",
): Promise<void> {
  const par = requireUid();
  await mutate((s) => {
    const cur = s.heures?.[id];
    if (!cur) throw new Error("Semaine introuvable.");
    const now = Date.now();
    s.heures![id] =
      statut === "validee"
        ? { ...cur, statut, validePar: par, valideLe: now, updatedAt: now }
        : { ...cur, statut, validePar: null, valideLe: null, updatedAt: now };
  });
}
