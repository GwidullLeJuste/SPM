/** MODE DÉMO — numérotation des devis gardée dans le navigateur. */
import { formatNumeroDevis, prochainApres } from "@/lib/numero-devis";

import { getState, mutate } from "./store";

const prochainActuel = (): number | null => {
  const s = getState();
  return (
    s.compteurs?.devis ??
    prochainApres(Object.values(s.reports).map((r) => r.numeroDevis))
  );
};

export async function getProchainDevis(): Promise<number | null> {
  return prochainActuel();
}

export async function setProchainDevis(n: number): Promise<void> {
  await mutate((s) => {
    s.compteurs = { ...(s.compteurs ?? {}), devis: n };
  });
}

export class CompteurNonRegle extends Error {
  constructor() {
    super(
      "La numérotation des devis n'est pas encore réglée : le patron indique le prochain numéro dans Paramètres.",
    );
  }
}

export async function attribuerNumeroDevis(reportId: string): Promise<string> {
  let numero = "";
  await mutate((s) => {
    const r = s.reports[reportId];
    if (!r) throw new Error("Devis introuvable.");
    if (r.numeroDevis?.trim()) {
      numero = r.numeroDevis;
      return;
    }
    const n =
      s.compteurs?.devis ??
      prochainApres(Object.values(s.reports).map((x) => x.numeroDevis)) ??
      1;
    numero = formatNumeroDevis(n);
    r.numeroDevis = numero;
    r.numeroDevisN = n;
    s.compteurs = { ...(s.compteurs ?? {}), devis: n + 1 };
  });
  return numero;
}
