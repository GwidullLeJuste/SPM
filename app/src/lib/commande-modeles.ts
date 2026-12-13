/**
 * Modèles de commande de matériel : chaque type (tablier, volet, porte de garage…) a ses
 * propres champs à remplir, pour que le patron ait tout ce qu'il faut pour commander.
 */
export type ChampModele = {
  cle: string;
  label: string;
  /** mm : nombre en millimètres ; choix : une option ; texte : libre */
  type: "mm" | "choix" | "texte";
  options?: string[];
  requis?: boolean;
  placeholder?: string;
};

export type ModeleCommande = {
  id: string;
  titre: string;
  champs: ChampModele[];
  /** Toujours vrai pour ce modèle (ex. « Pose en rénovation »), rappelé dans la commande */
  fixe?: string[];
  /** Photos de l'existant à prendre */
  photos?: string;
};

const LARGEUR: ChampModele = {
  cle: "largeur",
  label: "Largeur finie (mm)",
  type: "mm",
  requis: true,
  placeholder: "Ex. 770",
};
const HAUTEUR: ChampModele = {
  cle: "hauteur",
  label: "Hauteur finie (mm)",
  type: "mm",
  requis: true,
  placeholder: "Ex. 2300",
};
const COLORIS: ChampModele = {
  cle: "coloris",
  label: "Coloris",
  type: "choix",
  options: ["Blanc", "Beige", "Gris", "Marron", "Noir", "Autre"],
  requis: true,
};
const MATERIAU: ChampModele = {
  cle: "materiau",
  label: "Matériau",
  type: "choix",
  options: ["PVC", "Alu"],
  requis: true,
};
const LAME: ChampModele = {
  cle: "lame",
  label: "Lame",
  type: "choix",
  options: ["Petite lame", "Grosse lame"],
  requis: true,
};
const MANOEUVRE: ChampModele = {
  cle: "manoeuvre",
  label: "Manœuvre",
  type: "choix",
  options: ["Sangle", "Treuil / manivelle", "Moteur filaire", "Moteur radio"],
  requis: true,
};
/** Porte de garage : cotes mesurées hors tout, ou sur la porte existante */
const COTES: ChampModele = {
  cle: "cotes",
  label: "Cotes",
  type: "choix",
  options: ["Cotes hors tout", "Cotes de la porte existante"],
  requis: true,
};

export const MODELES_COMMANDE: ModeleCommande[] = [
  {
    id: "tablier-vr",
    titre: "Tablier de volet roulant",
    photos:
      "La fenêtre entière avec le volet, la lame de près (profil et épaisseur), le coffre ouvert, l'étiquette s'il y en a une.",
    champs: [LARGEUR, HAUTEUR, COLORIS, MATERIAU, LAME],
  },
  {
    id: "volet-roulant",
    titre: "Volet roulant complet",
    photos:
      "La fenêtre entière, le coffre (intérieur et extérieur), la manœuvre (sangle, manivelle ou inverseur), les coulisses.",
    champs: [
      LARGEUR,
      HAUTEUR,
      COLORIS,
      MATERIAU,
      LAME,
      MANOEUVRE,
      {
        cle: "pose",
        label: "Pose",
        type: "choix",
        options: [
          "Rénovation (coffre extérieur)",
          "Monobloc",
          "Traditionnel (coffre maçonné)",
        ],
        requis: true,
      },
      {
        cle: "sortie",
        label: "Côté de la manœuvre",
        type: "choix",
        options: ["Gauche", "Droite"],
      },
    ],
  },
  {
    id: "moteur-vr",
    titre: "Moteur de volet roulant (Somfy)",
    photos:
      "L'étiquette du moteur, la tête du moteur et le câble, l'axe d'enroulement, l'inverseur ou la télécommande.",
    champs: [
      {
        cle: "commande",
        label: "Commande",
        type: "choix",
        options: ["Radio (télécommande fournie)", "Filaire (inverseur)"],
        requis: true,
      },
      {
        cle: "axe",
        label: "Axe d'enroulement",
        type: "choix",
        options: ["Octogonal 40", "Octogonal 60", "Rond / autre"],
        requis: true,
      },
      {
        cle: "couple",
        label: "Couple",
        type: "choix",
        options: ["6 Nm", "10 Nm", "15 Nm", "20 Nm", "Je ne sais pas"],
      },
      LARGEUR,
      HAUTEUR,
    ],
  },
  {
    id: "porte-garage",
    titre: "Porte de garage",
    photos:
      "La porte entière fermée (extérieur), l'intérieur avec le mécanisme, la serrure, les côtés et le linteau.",
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: ["Basculante", "Sectionnelle", "Enroulable", "Battante"],
        requis: true,
      },
      COTES,
      { cle: "largeur", label: "Largeur (mm)", type: "mm", requis: true },
      { cle: "hauteur", label: "Hauteur (mm)", type: "mm", requis: true },
      COLORIS,
      {
        cle: "motorisation",
        label: "Motorisation",
        type: "choix",
        options: ["Manuelle", "Motorisée"],
        requis: true,
      },
      {
        cle: "serrure",
        label: "Serrure",
        type: "choix",
        options: ["Avec serrure", "Sans serrure"],
      },
    ],
  },
  {
    id: "piece-garage",
    titre: "Pièce de porte de garage",
    photos:
      "La pièce à remplacer de près, son étiquette ou ses marquages, la porte entière.",
    champs: [
      {
        cle: "piece",
        label: "Pièce",
        type: "choix",
        options: [
          "Ressort",
          "Câble",
          "Galet",
          "Serrure",
          "Poignée",
          "Moteur",
          "Autre",
        ],
        requis: true,
      },
      {
        cle: "marque",
        label: "Marque de la porte",
        type: "texte",
        placeholder: "Ex. Hörmann",
      },
      {
        cle: "mesures",
        label: "Mesures / taille",
        type: "texte",
        placeholder: "Ex. ressort Ø 50, fil 5,5 mm",
      },
    ],
  },
  {
    id: "fenetre",
    titre: "Fenêtre / porte-fenêtre",
    photos:
      "La fenêtre entière (intérieur et extérieur), le dormant de près, la poignée, l'appui.",
    fixe: ["Cotes hors tout", "Pose en rénovation"],
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: ["Fenêtre", "Porte-fenêtre"],
        requis: true,
      },
      {
        cle: "largeur",
        label: "Largeur hors tout (mm)",
        type: "mm",
        requis: true,
        placeholder: "Ex. 1200",
      },
      {
        cle: "hauteur",
        label: "Hauteur hors tout (mm)",
        type: "mm",
        requis: true,
        placeholder: "Ex. 1350",
      },
      {
        cle: "ouverture",
        label: "Ouverture",
        type: "choix",
        options: [
          "1 vantail",
          "2 vantaux",
          "Oscillo-battant 1 vantail",
          "Oscillo-battant 2 vantaux",
          "Coulissant",
          "Fixe",
        ],
        requis: true,
      },
      {
        cle: "sens",
        label: "Sens (1 vantail, vu de l’intérieur)",
        type: "choix",
        options: ["Tirant gauche", "Tirant droit"],
      },
      MATERIAU,
      COLORIS,
      {
        cle: "vitrage",
        label: "Vitrage",
        type: "choix",
        options: ["Clair", "Dépoli", "Feuilleté (sécurité)"],
      },
    ],
  },
  {
    id: "cylindre",
    titre: "Cylindre / serrure",
    photos:
      "La serrure et le cylindre de près, la tranche de la porte (têtière), la clé.",
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: [
          "Cylindre européen",
          "Serrure 3 points",
          "Serrure en applique",
          "Serrure de boîte aux lettres",
          "Autre",
        ],
        requis: true,
      },
      {
        cle: "cotes",
        label: "Cotes du cylindre (mm)",
        type: "texte",
        placeholder: "Ex. 30 × 40",
      },
      {
        cle: "marque",
        label: "Marque / modèle",
        type: "texte",
        placeholder: "Ex. Fichet, Vachette",
      },
      {
        cle: "cles",
        label: "Nombre de clés",
        type: "texte",
        placeholder: "Ex. 3",
      },
    ],
  },
  {
    id: "vitrage",
    titre: "Vitrage",
    photos: "Le vitrage entier, l'intercalaire et ses marquages, la parclose.",
    champs: [
      LARGEUR,
      HAUTEUR,
      {
        cle: "composition",
        label: "Composition",
        type: "texte",
        requis: true,
        placeholder: "Ex. 4/16/4 feuilleté",
      },
    ],
  },
  {
    id: "autre",
    titre: "Autre matériel",
    photos:
      "L'élément à remplacer de près, son étiquette ou sa référence, l'endroit où il est posé.",
    champs: [],
  },
];

export const modeleParId = (
  id: string | null | undefined,
): ModeleCommande | undefined => MODELES_COMMANDE.find((m) => m.id === id);

/** Champs obligatoires pas remplis (libellés) */
export function champsManquants(
  m: ModeleCommande,
  details: Record<string, string>,
): string[] {
  return m.champs
    .filter((c) => c.requis && !(details[c.cle] ?? "").trim())
    .map((c) => c.label);
}

/** Valeur lisible d'un champ (« 770 mm ») */
export function valeurChamp(c: ChampModele, v: string): string {
  const t = v.trim();
  return c.type === "mm" && /^\d+([.,]\d+)?$/.test(t) ? `${t} mm` : t;
}

/**
 * « L 770 × H 2300 mm · Blanc · PVC · Petite lame » ; avec le choix des cotes ou les
 * rappels du modèle : « L 1200 × H 1350 mm (cotes hors tout) · … · Pose en rénovation ».
 */
export function resumeDetails(
  m: ModeleCommande | undefined,
  details: Record<string, string> | undefined,
): string {
  if (!m || !details) return "";
  const l = details.largeur?.trim();
  const h = details.hauteur?.trim();
  const dims = !!(l && h);
  // Choix des cotes (porte de garage) ou cotes imposées par le modèle (fenêtre)
  const choixCotes = m.champs.some((c) => c === COTES)
    ? details.cotes?.trim()
    : undefined;
  const cotes =
    choixCotes ||
    (m.fixe?.includes("Cotes hors tout") ? "Cotes hors tout" : "");
  const parts: string[] = [];
  if (dims)
    parts.push(`L ${l} × H ${h} mm${cotes ? ` (${cotes.toLowerCase()})` : ""}`);
  for (const c of m.champs) {
    const v = details[c.cle]?.trim();
    if (!v) continue;
    if (dims && (c.cle === "largeur" || c.cle === "hauteur")) continue;
    if (c === COTES && dims) continue;
    parts.push(
      c.type === "choix"
        ? v
        : `${c.label.replace(/ \(mm\)$/, "")} : ${valeurChamp(c, v)}`,
    );
  }
  for (const f of m.fixe ?? [])
    if (!(dims && f === "Cotes hors tout")) parts.push(f);
  return parts.join(" · ");
}
