/** MODE DÉMO — remplace services/plantages.ts : rien n'est envoyé ni montré. */
import type { Unsubscribe } from "firebase/firestore";

import type { Plantage, SourcePlantage } from "@/types/models";

import type { ErrorCallback } from "./workOrders";

export const PLANTAGES = "plantages";

export function noterEcran(_chemin: string | null): void {}

export async function signalerPlantage(
  _erreur: unknown,
  _source: SourcePlantage,
): Promise<void> {}

export function installerSuiviPlantages(): void {}

export function subscribePlantages(
  cb: (l: Plantage[]) => void,
  _onError?: ErrorCallback,
): Unsubscribe {
  cb([]);
  return () => undefined;
}

export async function classerPlantages(
  _ids: string[],
  _statut: Plantage["statut"],
): Promise<void> {}

export async function effacerPlantages(_ids: string[]): Promise<void> {}
