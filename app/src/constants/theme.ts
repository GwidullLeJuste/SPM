/**
 * Jetons de design SPM Bons (voir DESIGN.md).
 *
 * Un seul style : « Liquid Glass » (surfaces translucides floutées sur le fond d'écran),
 * en clair ou en sombre (suit le téléphone par défaut). Couleurs UNIQUEMENT par ces jetons.
 */

import "@/global.css";

import type { TextStyle } from "react-native";

/**
 * Sans couleur : noir, blanc et gris (les logos des bailleurs gardent les leurs ; le rouge
 * reste pour « en retard » et l'heure actuelle). `surFond` : texte posé sur le fond d'écran.
 */
export const Colors = {
  light: {
    text: "#000000",
    background: "#EEEEF1",
    backgroundElement: "#E6E6EA",
    backgroundSelected: "#D8D8DD",
    textSecondary: "rgba(60, 60, 67, 0.78)",
    primary: "#000000",
    primaryPressed: "#2C2C2E",
    onPrimary: "#FFFFFF",
    primarySoft: "rgba(0, 0, 0, 0.07)",
    danger: "#D7261E",
    onDanger: "#FFFFFF",
    dangerSoft: "rgba(215, 38, 30, 0.12)",
    success: "#000000",
    successSoft: "rgba(0, 0, 0, 0.07)",
    warning: "#3C3C43",
    warningSoft: "rgba(0, 0, 0, 0.07)",
    border: "rgba(0, 0, 0, 0.12)",
    card: "#FFFFFF",
    separator: "rgba(60, 60, 67, 0.16)",
    glass: "rgba(255, 255, 255, 0.55)",
    glassStrong: "rgba(255, 255, 255, 0.72)",
    glassVeil: "rgba(255, 255, 255, 0.22)",
    glassHi: "rgba(255, 255, 255, 0.95)",
    glassEdge: "rgba(0, 0, 0, 0.06)",
    glassSheen: "rgba(255, 255, 255, 0.55)",
    surFond: "#FFFFFF",
    interrupteur: "#000000",
    scrim: "rgba(0, 0, 0, 0.30)",
  },
  dark: {
    text: "#FFFFFF",
    background: "#000000",
    backgroundElement: "#2C2C2E",
    backgroundSelected: "#3A3A3C",
    textSecondary: "rgba(235, 235, 245, 0.68)",
    primary: "#FFFFFF",
    primaryPressed: "#D8D8DD",
    onPrimary: "#000000",
    primarySoft: "rgba(255, 255, 255, 0.16)",
    danger: "#FF5A4F",
    onDanger: "#000000",
    dangerSoft: "rgba(255, 90, 79, 0.18)",
    success: "#FFFFFF",
    successSoft: "rgba(255, 255, 255, 0.16)",
    warning: "#EBEBF5",
    warningSoft: "rgba(255, 255, 255, 0.16)",
    border: "rgba(255, 255, 255, 0.16)",
    card: "#1C1C1E",
    separator: "rgba(255, 255, 255, 0.14)",
    glass: "rgba(22, 22, 26, 0.62)",
    glassStrong: "rgba(22, 22, 26, 0.76)",
    glassVeil: "rgba(0, 0, 0, 0.20)",
    glassHi: "rgba(255, 255, 255, 0.38)",
    glassEdge: "rgba(255, 255, 255, 0.12)",
    glassSheen: "rgba(255, 255, 255, 0.16)",
    surFond: "#FFFFFF",
    interrupteur: "#636366",
    scrim: "rgba(0, 0, 0, 0.5)",
  },
} as const;

export type ColorScheme = "light" | "dark";

/** Ombres (syntaxe CSS `boxShadow`, prise en charge par React Native et le web). */
export const Elevation = {
  light: {
    glass: "0px 18px 36px -18px rgba(0, 0, 0, 0.25)",
    bar: "0px 18px 36px -18px rgba(0, 0, 0, 0.30)",
    accent: "0px 4px 12px rgba(0, 0, 0, 0.20)",
  },
  dark: {
    glass: "0px 20px 40px -18px rgba(0, 0, 0, 0.7)",
    bar: "0px 20px 40px -18px rgba(0, 0, 0, 0.75)",
    accent: "0px 4px 12px rgba(0, 0, 0, 0.35)",
  },
} as const;

/** Ombre des textes blancs posés sur le coucher de soleil ou une photo */
export const OmbreSurFond: TextStyle = {
  textShadowColor: "rgba(0, 0, 0, 0.3)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 8,
};

/** Tailles de texte (px). Texte courant : 17 minimum (lecture en extérieur). */
export const Type = {
  /** Légendes, badges, libellés d'onglets uniquement */
  caption: 14,
  /** Métadonnées seulement (date, numéro, aide courte) ; une info utile (adresse) prend `body` */
  small: 15,
  /** Texte courant */
  body: 17,
  /** Champs de saisie, boutons */
  bodyLarge: 18,
  /** Titre de section */
  section: 20,
  /** Titre dans la bulle d'en-tête */
  header: 22,
  /** Grand titre de page / connexion */
  title: 28,
  /** Grand titre d'onglet (« Ma journée », « Agenda »…) */
  largeTitle: 30,
  /** Bouton très haut (action principale de l'écran) */
  buttonXl: 19,
} as const;

/** Chiffres à chasse fixe : heures et nombres alignés d'une ligne à l'autre */
export const ChiffresAlignes: TextStyle = { fontVariant: ["tabular-nums"] };

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 800;

/** Hauteur minimale des zones tactiles (gants, chantier) */
export const MinTouchSize = 52;

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
  /** Grande carte */
  card: 26,
  /** Listes groupées et tuiles */
  cardIos: 20,
  /** Champs, recherche, contrôles segmentés */
  control: 16,
  bubble: 22,
  /** Barre d'onglets flottante */
  tabBar: 32,
  sheet: 28,
} as const;

/**
 * Mise en page. Deux formats seulement (l'app est verrouillée en portrait sur téléphone / tablette) :
 * - « mobile » : bulle d'en-tête flottante en haut + barre d'onglets flottante en bas ;
 * - « desktop » (web, ordinateur, largeur ≥ 1024) : barre latérale à gauche, colonne centrée ;
 *   entre 700 et 1024 px sur le web : barre latérale réduite aux icônes (« desktop-compact »).
 */
export const Layout = {
  /** Web : à partir de cette largeur, barre latérale complète */
  desktopBreakpoint: 1024,
  /** Web : à partir de cette largeur, barre latérale réduite aux icônes */
  sidebarBreakpoint: 700,
  sidebarWidth: 264,
  sidebarCompactWidth: 88,
  /** Largeur max de la colonne de contenu sur ordinateur */
  desktopMaxWidth: 1100,
  /** Marge entre les bords de l'écran et les éléments flottants */
  chromeMargin: 12,
  /** Bouton rond de la bulle d'en-tête */
  headerButton: 44,
  /** Hauteur de la barre d'onglets (hors marges / zone sûre) */
  tabBarHeight: 66,
  tabBarMaxWidth: 520,
  bubbleMaxWidth: 900,
} as const;

/** Animations : douces, 300–450 ms, désactivées si « Réduire les animations ». */
export const Motion = {
  /** cubic-bezier(.3, .7, .2, 1) */
  bezier: [0.3, 0.7, 0.2, 1] as const,
  duration: { fast: 300, normal: 380, slow: 450 },
  /** Décalage entre deux cartes / lignes qui apparaissent */
  stagger: 60,
  /** Échelle d'un élément pressé */
  pressedScale: 0.97,
  /** Glissement léger (px) au changement d'onglet */
  slide: 12,
  /** Glissement (px) des blocs et lignes qui apparaissent en cascade */
  appearSlide: 20,
} as const;

/** « #1F3A93 » + 0.4 → « rgba(31, 58, 147, 0.4) » ; une couleur déjà rgba est rendue telle quelle */
export function avecAlpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Style verre : teinte douce d'une couleur (fond léger + contour) ; le contenu prend la couleur */
export function teinteDouce(
  couleur: string,
  scheme: "light" | "dark",
  presse = false,
) {
  return {
    backgroundColor: avecAlpha(
      couleur,
      (scheme === "dark" ? 0.24 : 0.16) + (presse ? 0.12 : 0),
    ),
    borderWidth: 1,
    borderColor: avecAlpha(couleur, 0.55),
  };
}
