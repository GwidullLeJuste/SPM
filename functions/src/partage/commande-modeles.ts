// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Modèles de commande de matériel : chaque type (tablier, porte de garage, fenêtre…) a ses
 * propres champs à remplir, pour que le patron ait tout ce qu'il faut pour commander.
 * Un champ peut ne s'afficher que selon un autre (`si`), ex. la télécommande d'un moteur
 * radio.
 */
export type ChampModele = {
  cle: string;
  label: string;
  /** mm : nombre en millimètres ; choix : une option ; texte : libre */
  type: "mm" | "choix" | "texte";
  options?: string[];
  requis?: boolean;
  placeholder?: string;
  /** Affiché (et demandé) seulement si le champ `cle` vaut l'une des valeurs `parmi` */
  si?: { cle: string; parmi: string[] };
};

export type ModeleCommande = {
  id: string;
  titre: string;
  champs: ChampModele[];
  /** Toujours vrai pour ce modèle (ex. « Pose en rénovation »), rappelé dans la commande */
  fixe?: string[];
  /** Photos de l'existant à prendre */
  photos?: string;
  /** Au moins une photo obligatoire (ex. serrure) */
  photoRequise?: boolean;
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
/** Couleur : texte libre (ex. « Blanc RAL 9016 », « Gris anthracite ») */
const COLORIS: ChampModele = {
  cle: "coloris",
  label: "Couleur",
  type: "texte",
  requis: true,
  placeholder: "Ex. Blanc RAL 9016",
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
/** Cotes prises hors tout, sur l'existant, ou les deux (porte de garage, fenêtre) */
export const COTES_DEUX = "Les deux";
const COTES: ChampModele = {
  cle: "cotes",
  label: "Cotes",
  type: "choix",
  options: ["Cotes hors tout", "Cotes de l'existant", COTES_DEUX],
  requis: true,
};
const LARGEUR_COTES: ChampModele = {
  cle: "largeur",
  label: "Largeur (mm)",
  type: "mm",
  requis: true,
};
const HAUTEUR_COTES: ChampModele = {
  cle: "hauteur",
  label: "Hauteur (mm)",
  type: "mm",
  requis: true,
};
/** « Les deux » : largeur et hauteur ci-dessus hors tout, puis celles de l'existant */
const LARGEUR_EXISTANT: ChampModele = {
  cle: "largeurExistant",
  label: "Largeur de l'existant (mm)",
  type: "mm",
  requis: true,
  si: { cle: "cotes", parmi: [COTES_DEUX] },
};
const HAUTEUR_EXISTANT: ChampModele = {
  cle: "hauteurExistant",
  label: "Hauteur de l'existant (mm)",
  type: "mm",
  requis: true,
  si: { cle: "cotes", parmi: [COTES_DEUX] },
};

const PROFILS_CLE = [
  "Bâtard",
  "MV1",
  "MV2",
  "MV3",
  "MV4",
  "160600",
  "Y7",
  "Y8",
  "ABUS",
];

export const MODELES_COMMANDE: ModeleCommande[] = [
  {
    id: "tablier-vr",
    titre: "Tablier de volet roulant",
    photos:
      "La fenêtre entière avec le volet, la lame de près (profil et épaisseur), le coffre ouvert, l'étiquette s'il y en a une.",
    champs: [LARGEUR, HAUTEUR, COLORIS, MATERIAU, LAME],
  },
  {
    id: "axe-vr",
    titre: "Axe complet de volet roulant",
    photos:
      "Le coffre ouvert avec l'axe, les embouts et supports, la manœuvre (sangle, manivelle ou moteur).",
    champs: [
      {
        cle: "manoeuvre",
        label: "Manœuvre",
        type: "choix",
        options: ["Motorisé", "Manuel"],
        requis: true,
      },
      { ...LARGEUR, label: "Largeur finie du volet (mm)" },
      { ...HAUTEUR, label: "Hauteur finie du volet (mm)" },
    ],
  },
  {
    id: "moteur-vr",
    titre: "Moteur de volet roulant (Somfy)",
    photos:
      "L'étiquette du moteur, la tête du moteur et le câble, la bague et la couronne, le support, l'inverseur ou la télécommande.",
    champs: [
      {
        cle: "commande",
        label: "Type",
        type: "choix",
        options: ["Filaire", "Radio"],
        requis: true,
      },
      {
        cle: "telecommande",
        label: "Télécommande",
        type: "choix",
        options: ["Murale", "Portative"],
        requis: true,
        si: { cle: "commande", parmi: ["Radio"] },
      },
      {
        cle: "support",
        label: "Support moteur",
        type: "choix",
        options: ["Avec support", "Sans support"],
        requis: true,
      },
      {
        cle: "bague",
        label: "Bague et couronne",
        type: "choix",
        options: ["ZF54", "ZF64", "Octo 40", "Octo 60"],
        requis: true,
      },
    ],
  },
  {
    id: "porte-garage",
    titre: "Porte de garage basculante",
    photos:
      "La porte entière fermée (extérieur), l'intérieur avec le mécanisme, la serrure, les côtés et le linteau.",
    champs: [
      COTES,
      LARGEUR_COTES,
      HAUTEUR_COTES,
      LARGEUR_EXISTANT,
      HAUTEUR_EXISTANT,
      COLORIS,
    ],
  },
  {
    id: "fenetre",
    titre: "Fenêtre",
    fixe: ["Pose en rénovation"],
    photos:
      "La fenêtre entière (intérieur et extérieur), le dormant de près, la poignée, l'appui.",
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: ["Fenêtre", "Porte-fenêtre", "Coulissant"],
        requis: true,
      },
      MATERIAU,
      COTES,
      LARGEUR_COTES,
      HAUTEUR_COTES,
      LARGEUR_EXISTANT,
      HAUTEUR_EXISTANT,
      {
        cle: "vantaux",
        label: "Vantaux",
        type: "choix",
        options: ["1 vantail", "2 vantaux"],
        requis: true,
      },
      {
        cle: "principal",
        label: "Vantail principal (vu de l'intérieur)",
        type: "choix",
        options: ["Gauche", "Droite"],
        requis: true,
      },
      {
        cle: "fixes",
        label: "Parties fixes",
        type: "choix",
        options: ["Aucune", "1", "2"],
        requis: true,
      },
      {
        cle: "fixesCote",
        label: "Côté des parties fixes",
        type: "choix",
        options: [
          "Gauche",
          "Droite",
          "Gauche et droite",
          "En haut (imposte)",
          "En bas (allège)",
        ],
        requis: true,
        si: { cle: "fixes", parmi: ["1", "2"] },
      },
      COLORIS,
    ],
  },
  {
    id: "vitrage",
    titre: "Vitrage",
    photos: "Le vitrage entier, l'intercalaire et ses marquages, la parclose.",
    champs: [
      {
        ...LARGEUR,
        label: "Largeur finie du vitrage (mm)",
        placeholder: "Ex. 640",
      },
      {
        ...HAUTEUR,
        label: "Hauteur finie du vitrage (mm)",
        placeholder: "Ex. 1180",
      },
      {
        cle: "composition",
        label: "Composition ou épaisseur",
        type: "texte",
        requis: true,
        placeholder: "Ex. 4/16/4 feuilleté, ou 24 mm",
      },
    ],
  },
  {
    id: "cylindre",
    titre: "Cylindre / verrou",
    photos:
      "Le cylindre ou le verrou de près, la tranche de la porte (têtière), la clé.",
    champs: [
      {
        cle: "type",
        label: "Type",
        type: "choix",
        options: ["Cylindre", "Verrou"],
        requis: true,
      },
      {
        cle: "bouton",
        label: "Bouton",
        type: "choix",
        options: ["Sans bouton", "À bouton"],
        requis: true,
        si: { cle: "type", parmi: ["Cylindre"] },
      },
      {
        cle: "cotes",
        label: "Cotes (mm)",
        type: "texte",
        requis: true,
        placeholder: "Ex. 30 × 40",
        si: { cle: "type", parmi: ["Cylindre"] },
      },
      {
        cle: "profil",
        label: "Profil de clé",
        type: "choix",
        options: PROFILS_CLE,
        requis: true,
      },
      {
        cle: "cles",
        label: "Nombre de clés au total (facultatif)",
        type: "texte",
        placeholder: "Ex. 5",
      },
    ],
  },
  {
    id: "serrure",
    titre: "Serrure",
    photoRequise: true,
    photos:
      "La serrure de près (obligatoire), la têtière sur la tranche de la porte, l'étiquette ou le marquage s'il y en a un.",
    champs: [
      {
        cle: "marque",
        label: "Marque (si connue)",
        type: "texte",
        placeholder: "Ex. Fichet",
      },
      {
        cle: "modele",
        label: "Modèle (si connu)",
        type: "texte",
        placeholder: "Ex. 690 S",
      },
    ],
  },
  {
    id: "autre",
    titre: "Autre matériel",
    photos:
      "L'élément à remplacer de près, son étiquette ou sa référence, l'endroit où il est posé.",
    champs: [
      {
        cle: "dimensions",
        label: "Dimensions (facultatif)",
        type: "texte",
        placeholder: "Ex. 200 × 300 mm",
      },
    ],
  },
];

export const modeleParId = (
  id: string | null | undefined,
): ModeleCommande | undefined => MODELES_COMMANDE.find((m) => m.id === id);

/** Le champ est-il à afficher (sa condition `si` est remplie) ? */
export function champVisible(
  c: ChampModele,
  details: Record<string, string>,
): boolean {
  return !c.si || c.si.parmi.includes((details[c.si.cle] ?? "").trim());
}

/** Champs affichés, dans l'ordre (un seul par clé) */
export function champsVisibles(
  m: ModeleCommande,
  details: Record<string, string>,
): ChampModele[] {
  const vus = new Set<string>();
  return m.champs.filter((c) => {
    if (!champVisible(c, details) || vus.has(c.cle)) return false;
    vus.add(c.cle);
    return true;
  });
}

/** Champs obligatoires pas remplis (libellés) */
export function champsManquants(
  m: ModeleCommande,
  details: Record<string, string>,
): string[] {
  return champsVisibles(m, details)
    .filter((c) => c.requis && !(details[c.cle] ?? "").trim())
    .map((c) => c.label);
}

/** Ne garde que les champs affichés et remplis */
export function detailsAGarder(
  m: ModeleCommande,
  details: Record<string, string>,
): Record<string, string> {
  const cles = new Set(champsVisibles(m, details).map((c) => c.cle));
  return Object.fromEntries(
    Object.entries(details)
      .filter(([k, v]) => cles.has(k) && v.trim())
      .map(([k, v]) => [k, v.trim()]),
  );
}

/** Valeur lisible d'un champ (« 770 mm ») */
export function valeurChamp(c: ChampModele, v: string): string {
  const t = v.trim();
  return c.type === "mm" && /^\d+([.,]\d+)?$/.test(t) ? `${t} mm` : t;
}

/** Libellé court d'un choix dans le résumé (ex. « 1 partie fixe ») */
function choixLisible(c: ChampModele, v: string): string {
  switch (c.cle) {
    case "principal":
      return `Vantail principal ${v.toLowerCase()}`;
    case "fixes":
      return v === "Aucune"
        ? "Sans partie fixe"
        : `${v} partie${v === "1" ? "" : "s"} fixe${v === "1" ? "" : "s"}`;
    case "fixesCote":
      return `Fixe ${v.toLowerCase()}`;
    case "telecommande":
      return `Télécommande ${v.toLowerCase()}`;
    case "profil":
      return `Profil ${v}`;
    default:
      return v;
  }
}

/**
 * « L 770 × H 2300 mm · Blanc · PVC · Petite lame » ; avec le choix des cotes :
 * « L 1200 × H 1350 mm (cotes hors tout) · … · Pose en rénovation ».
 */
export function resumeDetails(
  m: ModeleCommande | undefined,
  details: Record<string, string> | undefined,
): string {
  if (!m || !details) return "";
  const l = details.largeur?.trim();
  const h = details.hauteur?.trim();
  const dims = !!(l && h);
  const cotesChoix = m.champs.includes(COTES)
    ? details.cotes?.trim()
    : undefined;
  const parts: string[] = [];
  const deux = cotesChoix === COTES_DEUX;
  const le = details.largeurExistant?.trim();
  const he = details.hauteurExistant?.trim();
  if (dims)
    parts.push(
      `L ${l} × H ${h} mm${deux ? " (cotes hors tout)" : cotesChoix ? ` (${cotesChoix.toLowerCase()})` : ""}`,
    );
  if (deux && le && he)
    parts.push(`L ${le} × H ${he} mm (cotes de l'existant)`);
  for (const c of champsVisibles(m, details)) {
    const v = details[c.cle]?.trim();
    if (!v) continue;
    if (dims && (c.cle === "largeur" || c.cle === "hauteur")) continue;
    if (
      deux &&
      le &&
      he &&
      (c.cle === "largeurExistant" || c.cle === "hauteurExistant")
    )
      continue;
    if (c === COTES && dims) continue;
    if (c.cle === "cles") {
      parts.push(`${v} clé${v === "1" ? "" : "s"} au total`);
      continue;
    }
    if (c.cle === "dimensions" || c.cle === "coloris") {
      parts.push(v);
      continue;
    }
    parts.push(
      c.type === "choix"
        ? choixLisible(c, v)
        : `${c.label.replace(/ \(mm\)$/, "").replace(/ \((si connue?|facultatif)\)$/, "")} : ${valeurChamp(c, v)}${
            c.type === "texte" && / \(mm\)$/.test(c.label) && !/mm\s*$/i.test(v)
              ? " mm"
              : ""
          }`,
    );
  }
  parts.push(...(m.fixe ?? []));
  return parts.join(" · ");
}
