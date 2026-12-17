/**
 * État des sauvegardes (écran « Sauvegardes », patron seul). Voir functions/src/sauvegardes
 * et docs/SAUVEGARDES.md.
 */
import type { EtatSauvegardes } from "@/types/models";

import { appelServeur } from "./users";

export function getEtatSauvegardes(): Promise<EtatSauvegardes> {
  return appelServeur<Record<string, never>, EtatSauvegardes>(
    "etatSauvegardes",
    {},
  );
}
