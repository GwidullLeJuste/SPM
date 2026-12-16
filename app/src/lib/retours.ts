/**
 * Signalements (bug ou modification souhaitée) envoyés depuis les Paramètres.
 * Logique pure : vérification du texte, libellés, tri. Voir services/retours.ts.
 */
import type { Retour, StatutRetour, TypeRetour } from "@/types/models";

export const RETOUR_TEXTE_MAX = 3000;
export const RETOUR_REPONSE_MAX = 1000;

export const TYPES_RETOUR: Record<
  TypeRetour,
  { label: string; aide: string; placeholder: string }
> = {
  bug: {
    label: "Un bug",
    aide: "Quelque chose ne marche pas comme prévu.",
    placeholder:
      "Ce que vous faisiez, ce qui s'est passé, ce que vous attendiez…",
  },
  modification: {
    label: "Une modification",
    aide: "Une idée pour améliorer l'appli.",
    placeholder: "Ce que vous aimeriez changer ou ajouter, et pourquoi…",
  },
};

export const STATUTS_RETOUR: Record<StatutRetour, string> = {
  nouveau: "Envoyé",
  vu: "Lu par le patron",
  fait: "Fait",
  refuse: "Pas retenu",
};

/** Message d'erreur du texte, ou null s'il peut partir. */
export function erreurTexteRetour(texte: string): string | null {
  const t = texte.trim();
  if (t.length < 5) return "Décrivez en quelques mots.";
  if (t.length > RETOUR_TEXTE_MAX)
    return `${RETOUR_TEXTE_MAX} caractères au plus.`;
  return null;
}

/** Un signalement encore à regarder par le patron. */
export function retourOuvert(r: Pick<Retour, "statut">): boolean {
  return r.statut === "nouveau" || r.statut === "vu";
}

/** Les ouverts d'abord, puis du plus récent au plus ancien. */
export function trierRetours<T extends Pick<Retour, "statut" | "createdAt">>(
  l: T[],
): T[] {
  return [...l].sort(
    (a, b) =>
      Number(retourOuvert(b)) - Number(retourOuvert(a)) ||
      b.createdAt - a.createdAt,
  );
}

/** Ligne lisible du contexte (« iPhone 15 · ios 18.2 · version 1.0.0 »). */
export function texteContexte(c: Retour["contexte"]): string {
  return [c.appareil, c.plateforme, c.version && `version ${c.version}`]
    .filter(Boolean)
    .join(" · ");
}
