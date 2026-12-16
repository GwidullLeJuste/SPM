/**
 * Archives : l'appli ne charge en direct que les bons et documents des 12 derniers mois
 * (sinon, au bout de quelques années, des dizaines de milliers de fiches seraient
 * retéléchargées à chaque ouverture). Les plus anciens restent sur le serveur et se
 * cherchent à la demande (« Chercher dans les archives »).
 */
import { normalizeSearch } from "./annuaire";

/** Durée chargée en direct */
export const MOIS_EN_DIRECT = 12;

/**
 * Début de la période chargée en direct : minuit, il y a MOIS_EN_DIRECT mois.
 * Arrondi au jour : la valeur ne change qu'une fois par jour (pas de réabonnement).
 */
export function debutEnDirect(now: number = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setMonth(d.getMonth() - MOIS_EN_DIRECT);
  return d.getTime();
}

/** Réunit deux listes sans doublon (la première l'emporte), triées du plus récent au plus ancien. */
export function reunir<T extends { id: string; createdAt: number }>(
  a: readonly T[],
  b: readonly T[],
): T[] {
  const vus = new Set(a.map((x) => x.id));
  return [...a, ...b.filter((x) => !vus.has(x.id))].sort(
    (x, y) => y.createdAt - x.createdAt,
  );
}

/**
 * Recherche dans les archives : seulement par n° de bon ou nom du locataire
 * (choix du 16/12). Recherche vide : rien.
 */
export function trouveDansArchives(
  item: { numeroBon?: string | null; locataire?: { nom?: string | null } | null },
  q: string,
): boolean {
  const mots = normalizeSearch(q).split(/\s+/).filter(Boolean);
  if (!mots.length) return false;
  const n = item.numeroBon ?? "";
  const texte = normalizeSearch(n, n.replace(/\s+/g, ""), item.locataire?.nom);
  return mots.every((m) => texte.includes(m));
}
