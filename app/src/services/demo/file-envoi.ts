/** Démo : pas de file d'envoi (les données restent dans le navigateur). */
import { useMemo, useSyncExternalStore } from "react";

import type { Donnees, Op, OpDoc } from "@/lib/hors-ligne/logique";

import { getState } from "./store";

export async function vider(): Promise<void> {}
export async function initialiser(): Promise<void> {}
export async function ecrireDoc(_o: {
  type: "set" | "update" | "delete";
  chemin: string;
  data?: Donnees;
  merge?: boolean;
  garde?: Donnees;
  perdu?: { uid: string; nom: string };
  nouveau?: boolean;
  aussi?: OpDoc["aussi"];
  totaux?: boolean;
  condition?: Donnees;
}): Promise<void> {}
export type IssueCreation =
  | { etat: "cree" }
  | { etat: "existait"; chemin: string }
  | { etat: "inconnu" };
export async function issueCreation(
  _chemin: string,
  _ms: number,
): Promise<IssueCreation> {
  return { etat: "cree" };
}
/*
 * Démo seulement : quelques changements refusés inventés (un bon, une attestation, une
 * absence, une facture) pour montrer l'écran « Pas enregistré ». « Réessayer » les retire.
 */
let refusees: OpDoc[] | null = null;
const abonnes = new Set<() => void>();
const heure = 3_600_000;

function plus2Jours(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

function exemples(): OpDoc[] {
  const s = getState();
  const now = Date.now();
  const bon = Object.values(s.workOrders).find(
    (w) => w.locataire && w.status === "en_cours",
  );
  const doc = Object.values(s.reports).find(
    (r) => r.type === "attestation" && r.locataire && r.lignes?.length,
  );
  const facture = Object.values(s.expenses)[0];
  const abs = Object.values(s.absences ?? {})[0];
  const out: OpDoc[] = [];
  if (bon)
    out.push({
      id: "demo-refus-1",
      cree: now - 26 * heure,
      type: "update",
      chemin: `workOrders/${bon.id}`,
      data: { status: "termine", updatedAt: now - 26 * heure },
      garde: { status: "en_cours" },
    });
  if (doc)
    out.push({
      id: "demo-refus-2",
      cree: now - 5 * heure,
      type: "update",
      chemin: `reports/${doc.id}`,
      data: {
        lignes: [
          ...doc.lignes,
          {
            designation: "Remplacement joint de bonde",
            quantite: 1,
            prixUnitaireHT: 18,
          },
        ],
        travauxRealises:
          "Remplacement du mitigeur et du joint de bonde. Essai d'étanchéité fait avec le locataire.",
      },
    });
  if (abs)
    out.push({
      id: "demo-refus-3",
      cree: now - 3 * heure,
      type: "update",
      chemin: `absences/${abs.id}`,
      data: { du: abs.du, au: plus2Jours(abs.au) },
    });
  if (facture)
    out.push({
      id: "demo-refus-4",
      cree: now - 40 * 60_000,
      type: "update",
      chemin: `expenses/${facture.id}`,
      data: { montantTTC: 54.2, fournisseur: facture.fournisseur },
    });
  return out;
}

function liste(): OpDoc[] {
  if (!refusees) refusees = exemples();
  return refusees;
}
function changer(next: OpDoc[]) {
  refusees = next;
  abonnes.forEach((f) => f());
}
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
};

export function useRefusees(chemin?: string): readonly OpDoc[] {
  const tout = useSyncExternalStore(abonner, liste, liste);
  return useMemo(
    () => (chemin ? tout.filter((o) => o.chemin === chemin) : tout),
    [tout, chemin],
  );
}
export function oublierRefusee(id: string): void {
  changer(liste().filter((o) => o.id !== id));
}
/** Démo : le renvoi « réussit » (la modification disparaît de la liste). */
export function renvoyerRefusee(id: string): void {
  oublierRefusee(id);
}
export async function envoyerFichierPlusTard(
  _localUri: string,
  chemin: string,
  _contentType: string,
): Promise<string> {
  return chemin;
}
export function fichierEnAttente(_chemin: string): string | null {
  return null;
}
export const opsEnAttente = (): readonly Op[] => [];
export function useEnAttente(): number {
  return 0;
}
export const surChangementFile = (_f: () => void) => () => undefined;
export function oublierTout(_uid?: string): void {}
