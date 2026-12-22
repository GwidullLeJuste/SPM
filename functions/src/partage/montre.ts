// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Données de l'appli Apple Watch, envoyées par l'iPhone (WatchConnectivity).
 *
 * Reprend les données des widgets et ajoute, pour la fiche ouverte dans l'appli de la
 * montre seulement : les codes et notes d'accès (choix du patron), l'état du bon et les
 * actions permises (« Je commence », « Terminé », « Matériel récupéré »).
 * Un seul téléphone par rendez-vous (locataire, sinon gardien du bon) pour « Appeler » et
 * « SMS ». La complication du cadran n'affiche ni code, ni locataire, ni téléphone.
 *
 * Une action reçue de la montre est revérifiée ici (`actionPermise`) avant d'être
 * enregistrée : la montre n'est jamais crue sur parole.
 */
import type { Commande, Contact, WorkOrder } from "./models";

import { accesDuBon } from "./acces";
import { telLink } from "./format";
import { donneesWidgets, type EntreesWidgets, type RdvWidget } from "./widgets";

type RdvMontre = Omit<RdvWidget, "lien" | "gps" | "jour"> & {
  /** « a_faire » ou « en_cours » (les bons finis ne sont pas envoyés) */
  statut: "a_faire" | "en_cours";
  /** Chiffres et « + » seulement ; vide = pas de boutons sur la montre */
  telephone: string;
  codes: { label: string; code: string }[];
  notes: string[];
  peutCommencer: boolean;
  peutTerminer: boolean;
};

type MaterielMontre = {
  id: string;
  quoi: string;
  chez: string;
  pour: string;
  peutRecuperer: boolean;
};

export type MontreDonnees = {
  /** Prénom ; vide = déconnecté (la montre efface tout) */
  pour: string;
  bureau: boolean;
  rdvs: RdvMontre[];
  materiel: MaterielMontre[];
  majA: number;
};

export const MONTRE_VIDE: MontreDonnees = {
  pour: "",
  bureau: false,
  rdvs: [],
  materiel: [],
  majA: 0,
};

type ActionMontre =
  | { type: "commencer"; bonId: string }
  | { type: "terminer"; bonId: string }
  | { type: "recuperer"; commandeId: string };

export type EntreesMontre = EntreesWidgets & { contacts: readonly Contact[] };

const editeurDe = (role: EntreesWidgets["role"]) =>
  role === "admin" || role === "secretaire";

/** Le bon est à moi et pas encore commencé */
function peutCommencer(w: WorkOrder, uid: string): boolean {
  return (
    w.assignedTo.includes(uid) &&
    (w.status === "planifie" || w.status === "a_planifier")
  );
}

function peutTerminer(w: WorkOrder, uid: string): boolean {
  return w.assignedTo.includes(uid) && w.status === "en_cours";
}

/** Celui qui va la chercher, le demandeur ou le bureau (comme dans l'appli) */
function peutRecuperer(
  c: Commande,
  uid: string,
  role: EntreesWidgets["role"],
): boolean {
  return (
    c.statut === "a_recuperer" &&
    (editeurDe(role) || c.recuperateur === uid || c.demandePar === uid)
  );
}

export function donneesMontre(e: EntreesMontre): MontreDonnees {
  if (!e.uid || !e.prenom) return { ...MONTRE_VIDE, majA: e.now };
  const w = donneesWidgets(e);
  const bons = new Map(e.bons.map((b) => [b.id, b]));
  const commandes = new Map(e.commandes.map((c) => [c.id, c]));
  const contacts = [...e.contacts];

  const rdvs = w.rdvs.map((r): RdvMontre => {
    const { lien: _lien, gps: _gps, jour: _jour, ...reste } = r;
    const bon = r.bonId ? bons.get(r.bonId) : undefined;
    const acces = bon ? accesDuBon(bon, contacts) : { codes: [], notes: [] };
    return {
      ...reste,
      statut: bon?.status === "en_cours" ? "en_cours" : "a_faire",
      telephone: telLink(
        bon?.locataire?.telephone?.trim() ||
          bon?.contactSurPlace?.telephone?.trim(),
      ).slice("tel:".length),
      codes: acces.codes.map((k) => ({ label: k.label, code: k.code })),
      notes: acces.notes,
      peutCommencer: !!bon && peutCommencer(bon, e.uid),
      peutTerminer: !!bon && peutTerminer(bon, e.uid),
    };
  });

  const materiel = w.materiel.map((m): MaterielMontre => {
    const c = commandes.get(m.id);
    return { ...m, peutRecuperer: !!c && peutRecuperer(c, e.uid, e.role) };
  });

  return { pour: w.pour, bureau: w.bureau, rdvs, materiel, majA: e.now };
}

/** Lit une action venue de la montre ; null si elle est mal formée. */
export function lireAction(brut: unknown): ActionMontre | null {
  if (!brut || typeof brut !== "object") return null;
  const a = brut as Record<string, unknown>;
  const id = (v: unknown) =>
    typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v) ? v : null;
  if (a.type === "commencer" || a.type === "terminer") {
    const bonId = id(a.bonId);
    return bonId ? { type: a.type, bonId } : null;
  }
  if (a.type === "recuperer") {
    const commandeId = id(a.commandeId);
    return commandeId ? { type: "recuperer", commandeId } : null;
  }
  return null;
}

/**
 * L'action est-elle permise, d'après les données à jour de l'iPhone ?
 * Renvoie le message d'erreur à afficher sur la montre, ou null si c'est bon.
 */
export function actionPermise(
  a: ActionMontre,
  ctx: {
    uid: string;
    role: EntreesWidgets["role"];
    bons: readonly WorkOrder[];
    commandes: readonly Commande[];
  },
): string | null {
  if (!ctx.uid) return "Connectez-vous sur l'iPhone.";
  if (a.type === "recuperer") {
    const c = ctx.commandes.find((x) => x.id === a.commandeId);
    if (!c) return "Commande introuvable.";
    return peutRecuperer(c, ctx.uid, ctx.role)
      ? null
      : "Ce matériel n'est plus à récupérer par vous.";
  }
  const w = ctx.bons.find((x) => x.id === a.bonId);
  if (!w) return "Intervention introuvable.";
  if (a.type === "commencer")
    return peutCommencer(w, ctx.uid) ? null : "Intervention déjà commencée.";
  return peutTerminer(w, ctx.uid) ? null : "L'intervention n'est pas en cours.";
}
