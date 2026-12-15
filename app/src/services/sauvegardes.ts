/**
 * État des sauvegardes (écran « Sauvegardes », patron seul). Voir functions/src/sauvegardes
 * et docs/SAUVEGARDES.md.
 */
import { httpsCallable } from "firebase/functions";

import type { EtatSauvegardes } from "@/types/models";

import { functions } from "./firebase";
import { callableErrorMessage } from "./users";

export async function getEtatSauvegardes(): Promise<EtatSauvegardes> {
  try {
    const res = await httpsCallable<Record<string, never>, EtatSauvegardes>(
      functions,
      "etatSauvegardes",
    )({});
    return res.data;
  } catch (e) {
    throw new Error(callableErrorMessage(e), { cause: e });
  }
}
