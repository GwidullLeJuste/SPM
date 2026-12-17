/** Couleur et initiales des techniciens assignés à un bon (accent visuel par personne). */
import type { AppUser } from "@/types/models";

/**
 * Couleurs proposées pour les techniciens (pastilles, agenda), assez différentes les unes des autres
 * et des couleurs réservées de l'agenda (voir COULEURS_RESERVEES).
 */
export const COULEURS_TECH = [
  { nom: "Marine", hex: "#0D2B6B" },
  { nom: "Ciel", hex: "#0096D6" },
  { nom: "Turquoise", hex: "#00A89D" },
  { nom: "Vert foncé", hex: "#1B5E20" },
  { nom: "Olive", hex: "#7A7414" },
  { nom: "Jaune", hex: "#FEBD17" },
  { nom: "Lavande", hex: "#B39DDB" },
  { nom: "Bordeaux", hex: "#7B1035" },
  { nom: "Prune", hex: "#6A1B6A" },
  { nom: "Violet", hex: "#9C4DDB" },
  { nom: "Brun", hex: "#6D4C41" },
  { nom: "Noir", hex: "#222222" },
] as const;

/**
 * Couleurs réservées de l'agenda, jamais proposées à une personne :
 * bleu = couleur de base (événements sans bon, bon non assigné), rouge = non faisable,
 * gris = attestation ou devis en brouillon, rose = attestation faite, vert clair = devis fait
 * (sur la moitié de la bulle, l'autre moitié restant à la couleur du technicien) ; rouge foncé =
 * non faisable, orange = matériel à récupérer ; cadre rouge vif = urgence.
 */
export const COULEUR_BASE = "#1F6FEB";
export const COULEUR_BROUILLON = "#8E8E93";
export const COULEUR_ATTESTATION = "#F06292";
export const COULEUR_DEVIS = "#7CB342";
/** Non faisable (matériel manquant) : rouge foncé, bien distinct du rose des attestations */
export const COULEUR_NON_FAISABLE = "#C62828";
/** Matériel à récupérer avant d'y aller */
export const COULEUR_MATERIEL = "#F57C00";
/** Urgence : cadre rouge vif autour de la bulle */
export const COULEUR_URGENCE = "#E53935";
/** Rouge « non faisable » (clair et sombre) : réservé lui aussi */
export const COULEURS_RESERVEES = [
  COULEUR_BASE,
  COULEUR_BROUILLON,
  COULEUR_ATTESTATION,
  COULEUR_DEVIS,
  COULEUR_MATERIEL,
  "#E53935",
  "#C62828",
  "#E5534B",
  "#FF6961",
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

/** Mélange de deux couleurs « #RRGGBB » (t = part de la seconde). */
function melange(a: string, b: string, t: number): string {
  const v = (h: string, i: number) =>
    parseInt(h.replace("#", "").slice(i, i + 2), 16);
  return `#${[0, 2, 4]
    .map((i) => Math.round(v(a, i) * (1 - t) + v(b, i) * t))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Nuance d'une couleur de personne utilisable comme accent (texte, icônes, boutons) :
 * assombrie sur fond clair si elle est trop claire (jaune…), éclaircie sur fond sombre si elle
 * est trop foncée (marine, noir…). La teinte reste la même.
 */
export function accentLisible(hex: string, scheme: "light" | "dark"): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const vers = scheme === "light" ? "#000000" : "#FFFFFF";
  const ok = (h: string) =>
    scheme === "light" ? lab(h)[0] <= 58 : lab(h)[0] >= 58;
  for (let t = 0; t <= 0.8; t += 0.05) {
    const h = melange(hex, vers, t);
    if (ok(h)) return h;
  }
  return melange(hex, vers, 0.8);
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
export function techsDuBon<P extends Personne>(
  assignedTo: readonly string[],
  users: ReadonlyMap<string, P>,
): P[] {
  return assignedTo.map((u) => users.get(u)).filter((u): u is P => !!u);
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

/** Texte lisible sur un fond de cette couleur : noir sur fond clair (jaune…), blanc sinon. */
export function texteSur(hex: string): "#000000" | "#FFFFFF" {
  return lab(hex)[0] > 70 ? "#000000" : "#FFFFFF";
}
