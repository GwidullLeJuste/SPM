/**
 * MODE DÉMO — coordonnées servies avec l'aperçu (entreprise/entreprise.json, jamais dans le code),
 * modifications gardées dans le navigateur.
 */
import { ENTREPRISE_DEFAUT, type Entreprise } from "@/constants/entreprise";
import {
  champsModifies,
  nettoyerEntreprise,
  type JournalParametres,
} from "@/lib/parametres";

import { getState, mutate, newId } from "./store";

const base = () => (globalThis as { __B?: string }).__B ?? "/";

export async function getEntreprise(): Promise<Entreprise> {
  let servie: Partial<Entreprise> = {};
  try {
    const res = await fetch(`${base()}entreprise/entreprise.json`);
    if (res.ok) servie = (await res.json()) as Partial<Entreprise>;
  } catch {
    // aperçu hors ligne : valeurs par défaut
  }
  return {
    ...ENTREPRISE_DEFAUT,
    ...servie,
    ...(getState().parametres?.entreprise ?? {}),
  };
}

export async function saveEntreprise(
  avant: Entreprise,
  apres: Entreprise,
  par: { uid: string; nom: string },
): Promise<(keyof Entreprise)[]> {
  const propre = nettoyerEntreprise(apres);
  const champs = champsModifies(avant, propre);
  if (!champs.length) return [];
  await mutate((s) => {
    const p = (s.parametres ??= {});
    p.entreprise = propre;
    (p.journal ??= []).unshift({
      id: newId("j"),
      par: par.uid,
      parNom: par.nom,
      le: Date.now(),
      champs,
    });
  });
  return champs;
}

export async function noterJournal(
  par: { uid: string; nom: string },
  champs: string[],
): Promise<void> {
  await mutate((s) => {
    const p = (s.parametres ??= {});
    (p.journal ??= []).unshift({
      id: newId("j"),
      par: par.uid,
      parNom: par.nom,
      le: Date.now(),
      champs,
    });
  });
}

export async function getJournalParametres(
  n = 20,
): Promise<JournalParametres[]> {
  return (getState().parametres?.journal ?? []).slice(0, n);
}
