// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Libellés courts d'un bon pour l'agenda et les listes : n° de bon, locataire,
 * résidence et objet abrégé. Logique pure, sans React Native.
 */
import type { WorkOrder } from "./models";

/** « BT 2026 130400 », « OS-26-130659 »… (préfixe BT ajouté si le numéro est nu). */
export function numeroBonCourt(numeroBon: string): string {
  const n = numeroBon.trim();
  return /^[A-Za-z]/.test(n) ? n : `BT ${n}`;
}

/** Référence affichée : « Sans bon » pour une intervention sans bon de travaux, sinon le n° de bon. */
export function bonRef(wo: Pick<WorkOrder, "numeroBon" | "urgence">): string {
  return wo.urgence ? "Sans bon" : numeroBonCourt(wo.numeroBon);
}

/** Numéro interne d'une urgence (pas de bon) : « URG-20261212-1430 ». */
export function numeroUrgence(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `URG-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Nom du locataire, sinon « Logement vide » / « Parties communes ». */
export function locataireLabel(
  wo: Pick<WorkOrder, "locataire" | "lieuType">,
): string {
  const nom = wo.locataire?.nom?.trim();
  if (nom) return nom;
  if (wo.lieuType === "logement_vide") return "Logement vide";
  if (wo.lieuType === "parties_communes") return "Parties communes";
  return "Locataire non renseigné";
}

/** Début des consignes à retirer de l'objet (« merci de contacter… », « suite à… »). */
const CONSIGNES =
  /\s*(?:[-–,;:.]\s*)?\b(?:merci|svp|s'il vous pla[iî]t|contacter|appeler|pr[ée]venir|pr[ée]voir|voir avec|rdv|rendez-vous|t[ée]l\b|tel\s*:|suite [àa]|selon|conform[ée]ment|d[ée]lai)\b.*$/i;

/**
 * Objet court et lisible : première phrase, sans consignes ni parenthèses,
 * coupé à `max` caractères sur un mot (avec « … »).
 */
export function objetCourt(objet: string | null | undefined, max = 42): string {
  let s = (objet ?? "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  s = s.split(/(?<=[a-zà-ÿ\d)])\.\s+|\n/i)[0];
  s = s.replace(/\([^)]*\)/g, " ").replace(CONSIGNES, "");
  s = s
    .replace(/\s+/g, " ")
    .replace(/[\s,;:.\-–]+$/, "")
    .trim();
  if (!s) s = (objet ?? "").trim();
  if (s === s.toUpperCase() && /[A-Z]/.test(s))
    s = s.charAt(0) + s.slice(1).toLowerCase();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:.\-–]+$/, "")}…`;
}

/**
 * Qui ou où : le locataire, sinon l'endroit (« Parties communes · Bât A », « Logement vide · Bât B, Apt 12 »),
 * repris de l'adresse après la rue.
 */
export function quiOuOu(
  wo: Pick<WorkOrder, "locataire" | "lieuType" | "adresse" | "endroit">,
): string {
  const nom = wo.locataire?.nom?.trim();
  if (nom) return nom;
  // L'endroit saisi sur le bon, sinon ce qui suit la rue dans l'adresse
  const precision =
    wo.endroit?.trim() ||
    (wo.adresse?.rue ?? "")
      .split(",")
      .slice(1)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", ");
  return [locataireLabel(wo), precision].filter(Boolean).join(" · ");
}
