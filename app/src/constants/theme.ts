/**
 * Jetons de design SPM Bons (voir docs/DESIGN.md).
 *
 * Style iOS (couleurs système d'Apple, listes groupées), avec ou sans l'effet verre
 * (surfaces translucides floutées sur un fond dégradé doux), en clair ou en sombre.
 * Le schéma clair / sombre se choisit dans les Paramètres (défaut : sombre). Les couleurs passent UNIQUEMENT par ces jetons.
 */

import "@/global.css";

import { Platform, type TextStyle } from "react-native";

export const Colors = {
  light: {
    text: "#111418",
    background: "#F2F4F8",
    backgroundElement: "#E8EBF1",
    backgroundSelected: "#DCE1EA",
    textSecondary: "#596171",
    // Palette SPM (accent unique : bleu SPM)
    primary: "#1F3A93",
    primaryPressed: "#172C70",
    onPrimary: "#ffffff",
    primarySoft: "#DFE6F7",
    // Taches de couleur du fond « verre » (l'accent, sauf en Marine : bleu sous l'or)
    bgGlow: "#1F3A93",
    danger: "#C62828",
    onDanger: "#ffffff",
    dangerSoft: "#FCE8E8",
    success: "#2E7D32",
    successSoft: "#E3F2E4",
    warning: "#A15C00",
    warningSoft: "#FFF0D9",
    border: "#D3D8E1",
    card: "#ffffff",
    // Séparateurs fins (listes)
    separator: "rgba(17, 20, 24, 0.09)",
    // Verre (repris de Missel : --glass, --glass-strong, --glass-hi, --glass-edge)
    glass: "rgba(255, 255, 255, 0.55)",
    glassStrong: "rgba(255, 255, 255, 0.74)",
    glassVeil: "rgba(255, 255, 255, 0.30)",
    glassHi: "rgba(255, 255, 255, 0.90)",
    glassEdge: "rgba(20, 32, 70, 0.09)",
    glassSheen: "rgba(255, 255, 255, 0.55)",
    // Fond dégradé du style Verre (teintes de l'accent)
    bgTint1: "rgba(31, 58, 147, 0.20)",
    bgTint2: "rgba(91, 123, 224, 0.16)",
    // Voile derrière les feuilles / modales
    scrim: "rgba(10, 14, 24, 0.35)",
  },
  dark: {
    text: "#F2F4F8",
    background: "#0B0E14",
    backgroundElement: "#1A1E27",
    backgroundSelected: "#272C37",
    textSecondary: "#A6ADBB",
    // Palette SPM
    primary: "#6F8CEB",
    primaryPressed: "#5B7BE0",
    onPrimary: "#0B0E14",
    primarySoft: "#1F2B52",
    bgGlow: "#6F8CEB",
    danger: "#E5534B",
    onDanger: "#ffffff",
    dangerSoft: "#3A1719",
    success: "#6CC070",
    successSoft: "#16301B",
    warning: "#FFB74D",
    warningSoft: "#3A2A10",
    border: "#2F3542",
    card: "#151922",
    separator: "rgba(255, 255, 255, 0.08)",
    glass: "rgba(32, 38, 52, 0.52)",
    glassStrong: "rgba(22, 26, 36, 0.74)",
    glassVeil: "rgba(16, 20, 28, 0.25)",
    glassHi: "rgba(255, 255, 255, 0.10)",
    glassEdge: "rgba(255, 255, 255, 0.07)",
    glassSheen: "rgba(255, 255, 255, 0.10)",
    bgTint1: "rgba(91, 123, 224, 0.30)",
    bgTint2: "rgba(91, 123, 224, 0.18)",
    scrim: "rgba(0, 0, 0, 0.5)",
  },
} as const;

/**
 * Style « iOS » : couleurs système d'Apple (fonds groupés, libellés, séparateurs) et
 * couleurs d'état en contraste renforcé (lisibles en extérieur). L'accent reste celui du
 * thème choisi (bleu SPM par défaut).
 */
export const IosColors: Record<"light" | "dark", Partial<ThemeColorsBase>> = {
  light: {
    text: "#000000",
    // « Bleu SPM sobre » : gris très clair et net, cartes blanches sans ombre posées dessus
    background: "#F2F3F6",
    // Champs et contrôles : un cran plus foncé que le fond pour rester visibles dessus
    backgroundElement: "#E6E8ED",
    backgroundSelected: "#D1D1D6",
    // Contraste ≥ 4,5:1 sur le fond et sur les cartes (lecture en extérieur)
    textSecondary: "#55565C",
    card: "#FFFFFF",
    border: "#C6C6C8",
    separator: "rgba(60, 60, 67, 0.29)",
    danger: "#D70015",
    dangerSoft: "#FFE5E7",
    success: "#248A3D",
    successSoft: "#E3F5E8",
    warning: "#C93400",
    warningSoft: "#FFEEDC",
    glass: "rgba(255, 255, 255, 0.72)",
    glassStrong: "rgba(249, 249, 249, 0.82)",
    glassVeil: "rgba(255, 255, 255, 0.35)",
    scrim: "rgba(0, 0, 0, 0.30)",
  },
  dark: {
    text: "#FFFFFF",
    background: "#000000",
    backgroundElement: "#2C2C2E",
    backgroundSelected: "#3A3A3C",
    textSecondary: "#AEAEB2",
    card: "#1C1C1E",
    border: "#38383A",
    separator: "rgba(84, 84, 88, 0.6)",
    danger: "#FF6961",
    dangerSoft: "#3A1414",
    success: "#30DB5B",
    successSoft: "#0F2E18",
    warning: "#FFB340",
    warningSoft: "#3A2A10",
    glass: "rgba(30, 30, 30, 0.72)",
    glassStrong: "rgba(22, 22, 22, 0.82)",
    glassVeil: "rgba(0, 0, 0, 0.25)",
    scrim: "rgba(0, 0, 0, 0.5)",
  },
};

/**
 * Effet verre (interrupteur des Paramètres) : surfaces nettement transparentes,
 * floutées, avec un liseré clair et un reflet en haut à gauche, comme le verre d'iOS.
 */
export const VerreColors: Record<"light" | "dark", Partial<ThemeColorsBase>> = {
  light: {
    background: "#C3CADA",
    textSecondary: "#48484D",
    glass: "rgba(255, 255, 255, 0.40)",
    glassStrong: "rgba(255, 255, 255, 0.58)",
    glassVeil: "rgba(255, 255, 255, 0.22)",
    glassHi: "rgba(255, 255, 255, 0.95)",
    glassEdge: "rgba(255, 255, 255, 0.70)",
    glassSheen: "rgba(255, 255, 255, 0.60)",
  },
  dark: {
    background: "#05070C",
    glass: "rgba(46, 48, 58, 0.40)",
    glassStrong: "rgba(30, 32, 40, 0.62)",
    glassVeil: "rgba(0, 0, 0, 0.20)",
    glassHi: "rgba(255, 255, 255, 0.24)",
    glassEdge: "rgba(255, 255, 255, 0.13)",
    glassSheen: "rgba(255, 255, 255, 0.12)",
  },
};

/**
 * Thèmes de couleur au choix (Compte et affichage) : fond et couleur d'accent (boutons,
 * onglet actif, liens). Rouge / vert / orange d'état et PDF restent inchangés. « bleu » = SPM d'origine.
 * Accent clair assez foncé pour du texte blanc (contraste AA), accent sombre clair sous texte foncé.
 */
export type FondId =
  | "marine"
  | "bleu"
  | "sable"
  | "vert"
  | "lavande"
  | "rose"
  | "gris"
  | "ocean"
  | "ciel"
  | "nuit"
  | "menthe"
  | "olive"
  | "moutarde"
  | "jaune"
  | "orange"
  | "terracotta"
  | "rouge"
  | "bordeaux"
  | "prune"
  | "violet"
  | "cafe"
  | "ardoise"
  | "noir";
type Fond = {
  background: string;
  bgTint1: string;
  bgTint2: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  /** Texte sur l'accent, quand l'accent est clair (Jaune) */
  onPrimary?: string;
};
export const FONDS: Record<FondId, { label: string; light: Fond; dark: Fond }> =
  {
    // Par défaut : le bleu marine du logo (clé et lettres dorées)
    // Accent doré du logo (bronze en clair pour rester lisible sous texte blanc)
    marine: {
      label: "Marine",
      light: {
        background: "#F2F4F8",
        bgTint1: "rgba(31, 58, 147, 0.20)",
        bgTint2: "rgba(91, 123, 224, 0.16)",
        primary: "#8A6414",
        primaryPressed: "#6F500F",
        primarySoft: "#F5EBD5",
      },
      dark: {
        background: "#0F1A35",
        bgTint1: "rgba(91, 123, 224, 0.26)",
        bgTint2: "rgba(60, 90, 190, 0.20)",
        primary: "#E2B654",
        primaryPressed: "#CFA142",
        primarySoft: "#3A3322",
      },
    },
    bleu: {
      label: "Bleu",
      light: {
        background: "#F2F4F8",
        bgTint1: "rgba(31, 58, 147, 0.20)",
        bgTint2: "rgba(91, 123, 224, 0.16)",
        primary: "#1F3A93",
        primaryPressed: "#172C70",
        primarySoft: "#DFE6F7",
      },
      dark: {
        background: "#0B0E14",
        bgTint1: "rgba(91, 123, 224, 0.30)",
        bgTint2: "rgba(91, 123, 224, 0.18)",
        primary: "#6F8CEB",
        primaryPressed: "#5B7BE0",
        primarySoft: "#1F2B52",
      },
    },
    sable: {
      label: "Sable",
      light: {
        background: "#F6F1E9",
        bgTint1: "rgba(196, 150, 90, 0.24)",
        bgTint2: "rgba(232, 196, 140, 0.22)",
        primary: "#8A5A1E",
        primaryPressed: "#6E4815",
        primarySoft: "#F3E6D2",
      },
      dark: {
        background: "#13110D",
        bgTint1: "rgba(196, 150, 90, 0.26)",
        bgTint2: "rgba(196, 150, 90, 0.14)",
        primary: "#D9A866",
        primaryPressed: "#C8954F",
        primarySoft: "#3A2C18",
      },
    },
    vert: {
      label: "Vert",
      light: {
        background: "#EEF4F0",
        bgTint1: "rgba(46, 125, 80, 0.20)",
        bgTint2: "rgba(120, 190, 140, 0.20)",
        primary: "#1E6B43",
        primaryPressed: "#165434",
        primarySoft: "#DCEFE3",
      },
      dark: {
        background: "#0B120E",
        bgTint1: "rgba(80, 170, 110, 0.24)",
        bgTint2: "rgba(80, 170, 110, 0.14)",
        primary: "#6CC08E",
        primaryPressed: "#55AD7A",
        primarySoft: "#173424",
      },
    },
    lavande: {
      label: "Lavande",
      light: {
        background: "#F2F0F8",
        bgTint1: "rgba(110, 80, 190, 0.18)",
        bgTint2: "rgba(170, 140, 230, 0.20)",
        primary: "#5B3FB0",
        primaryPressed: "#48318E",
        primarySoft: "#E8E2F7",
      },
      dark: {
        background: "#100E18",
        bgTint1: "rgba(140, 110, 230, 0.26)",
        bgTint2: "rgba(140, 110, 230, 0.16)",
        primary: "#A891F0",
        primaryPressed: "#9479E6",
        primarySoft: "#2A2150",
      },
    },
    rose: {
      label: "Rose",
      light: {
        background: "#F8F0F2",
        bgTint1: "rgba(190, 80, 110, 0.16)",
        bgTint2: "rgba(240, 150, 170, 0.20)",
        primary: "#A3305A",
        primaryPressed: "#852447",
        primarySoft: "#F7E0E8",
      },
      dark: {
        background: "#150D10",
        bgTint1: "rgba(220, 100, 140, 0.24)",
        bgTint2: "rgba(220, 100, 140, 0.14)",
        primary: "#EC8FAE",
        primaryPressed: "#E0739A",
        primarySoft: "#45192A",
      },
    },
    gris: {
      label: "Gris",
      light: {
        background: "#F1F2F4",
        bgTint1: "rgba(90, 100, 120, 0.14)",
        bgTint2: "rgba(150, 160, 175, 0.16)",
        primary: "#3F4A5C",
        primaryPressed: "#2F3847",
        primarySoft: "#E3E6EB",
      },
      dark: {
        background: "#0E0F12",
        bgTint1: "rgba(140, 150, 170, 0.16)",
        bgTint2: "rgba(140, 150, 170, 0.10)",
        primary: "#A9B4C6",
        primaryPressed: "#94A0B4",
        primarySoft: "#262C36",
      },
    },
    ocean: {
      label: "Océan",
      light: {
        background: "#EDF5F6",
        bgTint1: "rgba(11, 110, 127, 0.20)",
        bgTint2: "rgba(11, 110, 127, 0.12)",
        primary: "#0B6E7F",
        primaryPressed: "#095866",
        primarySoft: "#DDEBED",
      },
      dark: {
        background: "#0A1214",
        bgTint1: "rgba(79, 195, 212, 0.26)",
        bgTint2: "rgba(79, 195, 212, 0.15)",
        primary: "#4FC3D4",
        primaryPressed: "#46ACBB",
        primarySoft: "#16373B",
      },
    },
    ciel: {
      label: "Ciel",
      light: {
        background: "#EEF4FB",
        bgTint1: "rgba(21, 101, 192, 0.20)",
        bgTint2: "rgba(21, 101, 192, 0.12)",
        primary: "#1565C0",
        primaryPressed: "#11519A",
        primarySoft: "#DEE9F6",
      },
      dark: {
        background: "#0A0F16",
        bgTint1: "rgba(100, 181, 246, 0.26)",
        bgTint2: "rgba(100, 181, 246, 0.15)",
        primary: "#64B5F6",
        primaryPressed: "#589FD8",
        primarySoft: "#1C3345",
      },
    },
    nuit: {
      label: "Nuit",
      light: {
        background: "#EFF0F7",
        bgTint1: "rgba(40, 53, 147, 0.20)",
        bgTint2: "rgba(40, 53, 147, 0.12)",
        primary: "#283593",
        primaryPressed: "#202A76",
        primarySoft: "#E1E3F0",
      },
      dark: {
        background: "#0B0C16",
        bgTint1: "rgba(140, 158, 255, 0.26)",
        bgTint2: "rgba(140, 158, 255, 0.15)",
        primary: "#8C9EFF",
        primaryPressed: "#7B8BE0",
        primarySoft: "#272C47",
      },
    },
    menthe: {
      label: "Menthe",
      light: {
        background: "#ECF6F3",
        bgTint1: "rgba(0, 121, 107, 0.20)",
        bgTint2: "rgba(0, 121, 107, 0.12)",
        primary: "#00796B",
        primaryPressed: "#006156",
        primarySoft: "#DBECEA",
      },
      dark: {
        background: "#09130F",
        bgTint1: "rgba(77, 208, 181, 0.26)",
        bgTint2: "rgba(77, 208, 181, 0.15)",
        primary: "#4DD0B5",
        primaryPressed: "#44B79F",
        primarySoft: "#163A33",
      },
    },
    olive: {
      label: "Olive",
      light: {
        background: "#F2F4EA",
        bgTint1: "rgba(91, 107, 18, 0.20)",
        bgTint2: "rgba(91, 107, 18, 0.12)",
        primary: "#5B6B12",
        primaryPressed: "#49560E",
        primarySoft: "#E8EADE",
      },
      dark: {
        background: "#10120A",
        bgTint1: "rgba(181, 201, 90, 0.26)",
        bgTint2: "rgba(181, 201, 90, 0.15)",
        primary: "#B5C95A",
        primaryPressed: "#9FB14F",
        primarySoft: "#333819",
      },
    },
    moutarde: {
      label: "Moutarde",
      light: {
        background: "#F8F3E4",
        bgTint1: "rgba(138, 101, 0, 0.20)",
        bgTint2: "rgba(138, 101, 0, 0.12)",
        primary: "#8A6500",
        primaryPressed: "#6E5100",
        primarySoft: "#EFE9DB",
      },
      dark: {
        background: "#14110A",
        bgTint1: "rgba(232, 184, 60, 0.26)",
        bgTint2: "rgba(232, 184, 60, 0.15)",
        primary: "#E8B83C",
        primaryPressed: "#CCA235",
        primarySoft: "#413411",
      },
    },
    // Jaune des outils de chantier ; en clair, un jaune plus foncé pour rester lisible en texte
    jaune: {
      label: "Jaune",
      light: {
        background: "#FAF6E6",
        bgTint1: "rgba(254, 189, 23, 0.28)",
        bgTint2: "rgba(254, 189, 23, 0.16)",
        primary: "#9C6F00",
        primaryPressed: "#7F5A00",
        primarySoft: "#FFF0C2",
      },
      dark: {
        background: "#121212",
        bgTint1: "rgba(254, 189, 23, 0.24)",
        bgTint2: "rgba(254, 189, 23, 0.12)",
        primary: "#FEBD17",
        primaryPressed: "#E5A800",
        primarySoft: "#3D3110",
        onPrimary: "#111111",
      },
    },
    orange: {
      label: "Orange",
      light: {
        background: "#FAF1EA",
        bgTint1: "rgba(179, 74, 0, 0.20)",
        bgTint2: "rgba(179, 74, 0, 0.12)",
        primary: "#B34A00",
        primaryPressed: "#8F3B00",
        primarySoft: "#F4E6DB",
      },
      dark: {
        background: "#150F0B",
        bgTint1: "rgba(255, 158, 87, 0.26)",
        bgTint2: "rgba(255, 158, 87, 0.15)",
        primary: "#FF9E57",
        primaryPressed: "#E08B4D",
        primarySoft: "#472C18",
      },
    },
    terracotta: {
      label: "Terracotta",
      light: {
        background: "#F8EFEC",
        bgTint1: "rgba(162, 59, 34, 0.20)",
        bgTint2: "rgba(162, 59, 34, 0.12)",
        primary: "#A23B22",
        primaryPressed: "#822F1B",
        primarySoft: "#F2E4E0",
      },
      dark: {
        background: "#150D0B",
        bgTint1: "rgba(240, 138, 110, 0.26)",
        bgTint2: "rgba(240, 138, 110, 0.15)",
        primary: "#F08A6E",
        primaryPressed: "#D37961",
        primarySoft: "#43271F",
      },
    },
    rouge: {
      label: "Rouge",
      light: {
        background: "#FAEEEE",
        bgTint1: "rgba(179, 38, 30, 0.20)",
        bgTint2: "rgba(179, 38, 30, 0.12)",
        primary: "#B3261E",
        primaryPressed: "#8F1E18",
        primarySoft: "#F4E1DF",
      },
      dark: {
        background: "#160B0B",
        bgTint1: "rgba(242, 130, 123, 0.26)",
        bgTint2: "rgba(242, 130, 123, 0.15)",
        primary: "#F2827B",
        primaryPressed: "#D5726C",
        primarySoft: "#442422",
      },
    },
    bordeaux: {
      label: "Bordeaux",
      light: {
        background: "#F7EDF0",
        bgTint1: "rgba(123, 30, 58, 0.20)",
        bgTint2: "rgba(123, 30, 58, 0.12)",
        primary: "#7B1E3A",
        primaryPressed: "#62182E",
        primarySoft: "#EDDFE3",
      },
      dark: {
        background: "#140A0D",
        bgTint1: "rgba(224, 122, 152, 0.26)",
        bgTint2: "rgba(224, 122, 152, 0.15)",
        primary: "#E07A98",
        primaryPressed: "#C56B86",
        primarySoft: "#3F222B",
      },
    },
    prune: {
      label: "Prune",
      light: {
        background: "#F5EDF5",
        bgTint1: "rgba(106, 27, 106, 0.20)",
        bgTint2: "rgba(106, 27, 106, 0.12)",
        primary: "#6A1B6A",
        primaryPressed: "#551655",
        primarySoft: "#EADFEA",
      },
      dark: {
        background: "#120B12",
        bgTint1: "rgba(213, 142, 213, 0.26)",
        bgTint2: "rgba(213, 142, 213, 0.15)",
        primary: "#D58ED5",
        primaryPressed: "#BB7DBB",
        primarySoft: "#3C283C",
      },
    },
    violet: {
      label: "Violet",
      light: {
        background: "#F3EFFA",
        bgTint1: "rgba(106, 53, 201, 0.20)",
        bgTint2: "rgba(106, 53, 201, 0.12)",
        primary: "#6A35C9",
        primaryPressed: "#552AA1",
        primarySoft: "#EAE3F7",
      },
      dark: {
        background: "#0F0B17",
        bgTint1: "rgba(183, 148, 246, 0.26)",
        bgTint2: "rgba(183, 148, 246, 0.15)",
        primary: "#B794F6",
        primaryPressed: "#A182D8",
        primarySoft: "#332945",
      },
    },
    cafe: {
      label: "Café",
      light: {
        background: "#F5F0EE",
        bgTint1: "rgba(109, 76, 65, 0.20)",
        bgTint2: "rgba(109, 76, 65, 0.12)",
        primary: "#6D4C41",
        primaryPressed: "#573D34",
        primarySoft: "#EBE6E4",
      },
      dark: {
        background: "#120F0D",
        bgTint1: "rgba(201, 163, 147, 0.26)",
        bgTint2: "rgba(201, 163, 147, 0.15)",
        primary: "#C9A393",
        primaryPressed: "#B18F81",
        primarySoft: "#382E29",
      },
    },
    ardoise: {
      label: "Ardoise",
      light: {
        background: "#EEF2F4",
        bgTint1: "rgba(55, 81, 95, 0.20)",
        bgTint2: "rgba(55, 81, 95, 0.12)",
        primary: "#37515F",
        primaryPressed: "#2C414C",
        primarySoft: "#E3E7E9",
      },
      dark: {
        background: "#0C1013",
        bgTint1: "rgba(147, 175, 190, 0.26)",
        bgTint2: "rgba(147, 175, 190, 0.15)",
        primary: "#93AFBE",
        primaryPressed: "#819AA7",
        primarySoft: "#293135",
      },
    },
    noir: {
      label: "Noir",
      light: {
        background: "#F2F2F2",
        bgTint1: "rgba(31, 31, 31, 0.20)",
        bgTint2: "rgba(31, 31, 31, 0.12)",
        primary: "#1F1F1F",
        primaryPressed: "#191919",
        primarySoft: "#E0E0E0",
      },
      dark: {
        background: "#0A0A0A",
        bgTint1: "rgba(224, 224, 224, 0.26)",
        bgTint2: "rgba(224, 224, 224, 0.15)",
        primary: "#E0E0E0",
        primaryPressed: "#C5C5C5",
        primarySoft: "#3F3F3F",
      },
    },
  };
export const FOND_IDS = Object.keys(FONDS) as FondId[];

/**
 * Fond marine en sombre : le fond, les cartes et les champs restent bleu marine
 * (au lieu du noir et des gris d'iOS). Fond « verre » un cran plus foncé.
 */
export const SurfacesMarine: {
  dark: Partial<ThemeColorsBase>;
  verreDark: Partial<ThemeColorsBase>;
} = {
  dark: {
    background: "#0F1A35",
    card: "#18264A",
    backgroundElement: "#1F2E56",
    backgroundSelected: "#2A3B66",
    border: "#2E3F6B",
    separator: "rgba(160, 180, 230, 0.16)",
    textSecondary: "#B4BCD0",
    bgGlow: "#4C6BD6",
    glass: "rgba(30, 44, 84, 0.66)",
    glassStrong: "rgba(20, 31, 62, 0.82)",
  },
  verreDark: {
    background: "#0A1430",
    glass: "rgba(40, 58, 110, 0.38)",
    glassStrong: "rgba(24, 36, 72, 0.62)",
  },
};

/** Couleurs de marque fixes (indépendantes du thème), ex. logo. */
export const Brand = {
  primary: "#1F3A93",
  danger: "#C62828",
  success: "#2E7D32",
} as const;

export type ColorScheme = "light" | "dark";
type ThemeColorsBase = { [K in keyof typeof Colors.light]: string };
export type ThemeColors = { [K in keyof typeof Colors.light]: string };
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Ombres (syntaxe CSS `boxShadow`, prise en charge par React Native et le web). */
export const Elevation = {
  light: {
    /** Cartes en verre (--glass-shadow) */
    glass:
      "0px 6px 24px rgba(20, 32, 70, 0.08), 0px 1px 2px rgba(20, 32, 70, 0.06)",
    /** Bulle d'en-tête, barre d'onglets, feuilles */
    bar: "0px 12px 36px rgba(10, 14, 24, 0.16), 0px 2px 6px rgba(10, 14, 24, 0.06)",
    /** Bouton principal (halo de l'accent) */
    accent: "0px 4px 12px rgba(31, 58, 147, 0.30)",
  },
  dark: {
    glass: "0px 8px 30px rgba(0, 0, 0, 0.35)",
    bar: "0px 12px 36px rgba(0, 0, 0, 0.45)",
    accent: "0px 4px 12px rgba(0, 0, 0, 0.35)",
  },
} as const;

/** Police système moderne uniquement (pas d'empattement). */
export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: "system-ui",
    /** iOS `UIFontDescriptorSystemDesignSerif` (non utilisé dans l'interface) */
    serif: "ui-serif",
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: "ui-rounded",
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "var(--font-display)",
    serif: "var(--font-serif)",
    rounded: "var(--font-rounded)",
    mono: "var(--font-mono)",
  },
});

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

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

/** Hauteur minimale des zones tactiles (gants, chantier) */
export const MinTouchSize = 52;

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
  /** Carte en style Verre */
  card: 22,
  /** Carte sans verre (style iOS par défaut) : grand arrondi, sans ombre */
  cardClassic: 16,
  /** Liste groupée iOS en style verre */
  cardIos: 12,
  /** Champ, recherche (iOS) */
  controlIos: 10,
  /** Champs, recherche, contrôles segmentés (Verre) */
  control: 16,
  /** Bulle d'en-tête flottante */
  bubble: 22,
  /** Barre d'onglets flottante */
  tabBar: 28,
  /** Feuilles / modales */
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
