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
const MANOEUVRE: ChampModele = {
  cle: "manoeuvre",
  label: "Manœuvre",
  type: "choix",
  options: ["Sangle", "Treuil / manivelle", "Moteur filaire", "Moteur radio"],
  requis: true,
};

export const MODELES_COMMANDE: ModeleCommande[] = [
  {
    id: "tablier-vr",
    titre: "Tablier de volet roulant",
    champs: [
      LARGEUR,
      HAUTEUR,
      COLORIS,
      MATERIAU,
      {
        cle: "lame",
        label: "Lame",
        type: "choix",
        options: ["Petite lame", "Grosse lame"],
        requis: true,
      },
    ],
  },
  {
    id: "volet-roulant",
    titre: "Volet roulant complet",
    champs: [
      LARGEUR,
      HAUTEUR,
      COLORIS,
      MATERIAU,
      {
        cle: "lame",
        label: "Lame",
        type: "choix",
        options: ["Petite lame", "Grosse lame"],
        requis: true,
      },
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
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: ["Basculante", "Sectionnelle", "Enroulable", "Battante"],
        requis: true,
      },
      {
        cle: "largeur",
        label: "Largeur du passage (mm)",
        type: "mm",
        requis: true,
      },
      {
        cle: "hauteur",
        label: "Hauteur du passage (mm)",
        type: "mm",
        requis: true,
      },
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
    id: "cylindre",
    titre: "Cylindre / serrure",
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
  { id: "autre", titre: "Autre matériel", champs: [] },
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

/** « L 770 × H 2300 mm · Blanc · PVC · Petite lame » */
export function resumeDetails(
  m: ModeleCommande | undefined,
  details: Record<string, string> | undefined,
): string {
  if (!m || !details) return "";
  const l = details.largeur?.trim();
  const h = details.hauteur?.trim();
  const parts: string[] = [];
  if (l && h) parts.push(`L ${l} × H ${h} mm`);
  for (const c of m.champs) {
    if (
      (l && h && (c.cle === "largeur" || c.cle === "hauteur")) ||
      !details[c.cle]?.trim()
    )
      continue;
    parts.push(
      c.type === "choix"
        ? details[c.cle].trim()
        : `${c.label.replace(/ \(mm\)$/, "")} : ${valeurChamp(c, details[c.cle])}`,
    );
  }
  return parts.join(" · ");
}
