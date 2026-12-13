/** Couleur et initiales des techniciens assignés à un bon (accent visuel par personne). */
import type { AppUser } from "@/types/models";

/**
 * Couleurs proposées pour les techniciens (pastilles, agenda) : assez foncées pour un texte blanc
 * et assez différentes les unes des autres.
 */
export const COULEURS_TECH = [
  { nom: "Bleu", hex: "#1F6FEB" },
  { nom: "Marine", hex: "#0D2B6B" },
  { nom: "Ciel", hex: "#0096D6" },
  { nom: "Turquoise", hex: "#00A89D" },
  { nom: "Sapin", hex: "#1B5E20" },
  { nom: "Vert", hex: "#2F9E44" },
  { nom: "Pomme", hex: "#7CB342" },
  { nom: "Olive", hex: "#7A7414" },
  { nom: "Moutarde", hex: "#E0A800" },
  { nom: "Orange", hex: "#F57C00" },
  { nom: "Brique", hex: "#B33A12" },
  { nom: "Rouge", hex: "#E53935" },
  { nom: "Corail", hex: "#FF7F66" },
  { nom: "Bordeaux", hex: "#7B1035" },
  { nom: "Framboise", hex: "#D81B60" },
  { nom: "Rose", hex: "#F06292" },
  { nom: "Prune", hex: "#6A1B6A" },
  { nom: "Violet", hex: "#9C4DDB" },
  { nom: "Indigo", hex: "#3F51B5" },
  { nom: "Lavande", hex: "#9FA8DA" },
  { nom: "Brun", hex: "#6D4C41" },
  { nom: "Taupe", hex: "#A1887F" },
  { nom: "Ardoise", hex: "#546E7A" },
  { nom: "Noir", hex: "#222222" },
] as const;

export const PALETTE_TECH = COULEURS_TECH.map((c) => c.hex);

/** Écart minimal entre les couleurs de deux personnes de l'équipe (distance CIE76). */
export const ECART_MIN = 30;

function lab(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const lin = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin(0), lin(2), lin(4)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Distance perçue entre deux couleurs (0 = identiques). */
export function ecartCouleurs(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** La personne de l'équipe (autre que `uid`) dont la couleur est trop proche de `hex`, sinon null. */
export function couleurTropProche<
  T extends Pick<AppUser, "uid" | "displayName" | "color">,
>(hex: string, uid: string, equipe: readonly T[]): T | null {
  return (
    equipe.find(
      (u) =>
        u.uid !== uid && !!u.color && ecartCouleurs(u.color, hex) < ECART_MIN,
    ) ?? null
  );
}

type Personne = Pick<AppUser, "uid" | "displayName" | "color">;

/** Les personnes assignées, dans l'ordre, celles inconnues ignorées. */
export function techsDuBon(
  assignedTo: readonly string[],
  users: ReadonlyMap<string, Personne>,
): Personne[] {
  return assignedTo.map((u) => users.get(u)).filter((u): u is Personne => !!u);
}

/** Couleur d'accent d'un bon : celle du premier technicien assigné qui en a une. */
export function couleurBon(
  assignedTo: readonly string[],
  users: ReadonlyMap<string, Personne>,
): string | null {
  return techsDuBon(assignedTo, users).find((u) => u.color)?.color ?? null;
}

/** « Ludwig » → « L » ; « Jean Martin » → « JM » */
/** « Romain » → « ROM » : les 3 premières lettres du prénom, pour la pastille du technicien */
export function troisLettres(nom: string): string {
  const prenom = nom.trim().split(/[\s-]+/)[0] ?? "";
  return prenom ? [...prenom].slice(0, 3).join("").toUpperCase() : "?";
}

export function initiales(nom: string): string {
  const mots = nom
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);
  if (!mots.length) return "?";
  return (
    mots.length === 1 ? mots[0][0] : mots[0][0] + mots[mots.length - 1][0]
  ).toUpperCase();
}
