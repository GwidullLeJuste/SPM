/**
 * Suivi des plantages, sans service extérieur : une erreur non rattrapée (page qui plante,
 * erreur JavaScript, promesse rejetée sans suite) part dans `plantages/{id}`, lu par Ludwig
 * seul (jeton « voitPlantages »), par la file des envois (part aussi sans réseau, plus tard).
 * Limites sur le téléphone : même plantage une fois par 24 h, 10 envois par jour au plus.
 * Ne lance jamais d'erreur et ne se rappelle jamais lui-même. Voir lib/plantages.ts.
 */
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from "firebase/firestore";

import { contexteAppareil } from "@/lib/contexte-appareil";
import { lire, ecrire } from "@/lib/hors-ligne/stockage";
import {
  autoriserEnvoi,
  decrirePlantage,
  type EtatEnvois,
  type SourcePlantage,
} from "@/lib/plantages";

import { ecrireDoc } from "./file-envoi";
import { auth, db } from "./firebase";
import type { ErrorCallback } from "./workOrders";
import type { Plantage } from "@/types/models";

export const PLANTAGES = "plantages";
const CLE = "plantages-envoyes";
let etat: EtatEnvois | undefined;
let charge = false;
let enCours = false;
/** Écran affiché (mis à jour par le menu principal) */
let ecranActuel: string | null = null;

export function noterEcran(chemin: string | null): void {
  ecranActuel = chemin;
}

const nouvelId = () =>
  `plantage-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function signalerPlantage(
  erreur: unknown,
  source: SourcePlantage,
): Promise<void> {
  if (enCours) return; // un plantage pendant l'envoi d'un plantage : on s'arrête là
  enCours = true;
  try {
    const user = auth.currentUser;
    if (!user) return; // pas connecté : les règles refuseraient
    const { texte, plantage } = decrirePlantage(erreur, ecranActuel, source);
    if (!charge) {
      charge = true;
      etat = (await lire<EtatEnvois>(CLE).catch(() => undefined)) ?? etat;
    }
    const r = autoriserEnvoi(etat, plantage.empreinte, Date.now());
    etat = r.etat;
    if (!r.ok) return;
    await ecrire(CLE, etat).catch(() => undefined);
    await ecrireDoc({
      type: "set",
      chemin: `${PLANTAGES}/${nouvelId()}`,
      data: {
        texte,
        auteurUid: user.uid,
        auteurNom: (user.displayName ?? "").trim().slice(0, 100),
        createdAt: Date.now(),
        statut: "nouveau",
        contexte: contexteAppareil(),
        plantage: { ...plantage },
      },
    });
  } catch {
    // jamais d'erreur depuis le suivi des plantages
  } finally {
    enCours = false;
  }
}

let installe = false;

/** Branche le suivi des erreurs non rattrapées (une seule fois, au démarrage). */
export function installerSuiviPlantages(): void {
  if (installe) return;
  installe = true;
  try {
    const g = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler?: () =>
          | ((e: unknown, fatal?: boolean) => void)
          | undefined;
        setGlobalHandler?: (h: (e: unknown, fatal?: boolean) => void) => void;
      };
      addEventListener?: (t: string, f: (ev: unknown) => void) => void;
      document?: unknown;
    };
    const eu = g.ErrorUtils;
    if (eu?.setGlobalHandler) {
      const avant = eu.getGlobalHandler?.();
      eu.setGlobalHandler((e, fatal) => {
        void signalerPlantage(e, "global");
        avant?.(e, fatal);
      });
    }
    if (g.document && typeof g.addEventListener === "function") {
      g.addEventListener("error", (ev) => {
        const e = ev as { error?: unknown; message?: unknown };
        void signalerPlantage(e.error ?? { message: e.message }, "global");
      });
      g.addEventListener("unhandledrejection", (ev) => {
        void signalerPlantage((ev as { reason?: unknown }).reason, "promesse");
      });
    }
  } catch {
    // jamais d'erreur depuis le suivi des plantages
  }
}

/** Ludwig : les 300 derniers plantages. */
export function subscribePlantages(
  cb: (l: Plantage[]) => void,
  onError?: ErrorCallback,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, PLANTAGES), orderBy("createdAt", "desc"), limit(300)),
    (s) =>
      cb(
        s.docs.map((d) => ({
          ...(d.data() as Omit<Plantage, "id">),
          id: d.id,
        })),
      ),
    (e) => onError?.(e),
  );
}

/** Ludwig : marque faits (corrigés) ou rouvre les plantages donnés. */
export async function classerPlantages(
  ids: string[],
  statut: Plantage["statut"],
): Promise<void> {
  for (const id of ids)
    await ecrireDoc({
      type: "update",
      chemin: `${PLANTAGES}/${id}`,
      data: { statut, traiteLe: Date.now() },
    });
}

/** Ludwig : efface les plantages donnés. */
export async function effacerPlantages(ids: string[]): Promise<void> {
  for (const id of ids)
    await ecrireDoc({ type: "delete", chemin: `${PLANTAGES}/${id}` });
}
