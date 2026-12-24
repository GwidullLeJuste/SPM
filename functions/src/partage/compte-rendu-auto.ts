// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Compte-rendu écrit tout seul à partir des codes BPU choisis (sans IA),
 * d'après le « Guide des attestations » (docs/Guide_attestations_codes_BPU.docx),
 * et contrôles des règles de chiffrage Erilia (remise en jeu, déplacement…).
 *
 * Aucun prix ici : le seuil du déplacement se calcule avec les prix des lignes.
 */
import { normalizeSearch } from "./annuaire";
import { lineTotalHT } from "./format";
import type { Bpu, ModeleCompteRendu, ReportLine } from "./models";

type Equipement = "volet" | "fenetre" | "porte" | "autre";

interface TexteType {
  /** Étapes des travaux ; « {q} » = quantité, « {s} » = « s » si plus d'une. */
  travaux: string[];
  /** Essai final (mis une seule fois, à la fin des étapes). */
  essai?: string;
  equipement?: Equipement;
  /** Remise en jeu : ses étapes passent après les fournitures. */
  remiseEnJeu?: boolean;
  /** Étapes mises avant toutes les autres (ouverture du coffre…). */
  preparation?: string[];
}

const ESSAI_VOLET = "Essais de fonctionnement en montée et en descente.";
const ESSAI_OUVRANT = "Essais d'ouverture, de fermeture et de verrouillage.";

const VR_REMISE_EN_JEU: TexteType = {
  preparation: [
    "Ouverture du coffre, dépose de la sangle et de l'axe avec le tablier.",
  ],
  travaux: [
    "Remise en jeu du volet roulant : remplacement du ressort, de la genouillère et de la sangle si nécessaire.",
    "Repose de l'axe et du tablier, réglage et équilibrage du volet roulant.",
    "Refixation du coffre.",
  ],
  essai: ESSAI_VOLET,
  equipement: "volet",
  remiseEnJeu: true,
};

const tablier = (quoi: string): TexteType => ({
  travaux: [
    "Dépose de l'ancien tablier.",
    `Fourniture et pose d'un tablier neuf ${quoi}.`,
    "Réglage et ajustage du volet roulant.",
  ],
  essai: ESSAI_VOLET,
  equipement: "volet",
});

/** « Dépose de l'ancien cylindre, fourniture et pose d'un cylindre neuf. » (f = féminin) */
const fourniture = (
  quoi: string,
  equipement: Equipement,
  essai = equipement === "volet" ? ESSAI_VOLET : ESSAI_OUVRANT,
  f = false,
): TexteType => ({
  travaux: [
    f
      ? `Dépose de l'ancienne ${quoi}, fourniture et pose d'une ${quoi} neuve.`
      : `Dépose de l'ancien ${quoi}, fourniture et pose d'un ${quoi} neuf.`,
  ],
  essai,
  equipement,
});

const remiseEnJeuOuvrant = (quoi: string): TexteType => ({
  travaux: [
    `Remise en jeu ${quoi} : dépose et repose du vantail, calage et réglage des paumelles, ajustage.`,
  ],
  essai: ESSAI_OUVRANT,
  equipement: quoi.includes("fen") ? "fenetre" : "porte",
  remiseEnJeu: true,
});

/** Textes types par code BPU (Erilia nouveau et ancien BPU, CDC Habitat, Batigère). */
const TEXTES_TYPES: Record<string, TexteType> = {
  // ---- Erilia : volets
  "ME2-7": VR_REMISE_EN_JEU,
  "SE2-6": {
    travaux: [
      "Révision complète du volet métallique, ajustage, réglage et équilibrage.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
    remiseEnJeu: true,
  },
  "ME5-71": {
    travaux: ["Remplacement de {q} lame{s} PVC endommagée{s} du tablier."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "ME5-61": {
    travaux: [
      "Remplacement de {q} lame{s} aluminium endommagée{s} du tablier.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "ME5-11": {
    travaux: [
      "Dépose du treuil défectueux.",
      "Fourniture et pose d'un treuil neuf identique à l'existant, réglage des fins de course.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "ME5-12": {
    travaux: ["Fourniture et pose d'une manivelle neuve."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "SE5-17": {
    travaux: ["Fourniture et pose d'un support de manivelle neuf."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "ME5-13": {
    travaux: [
      "Dépose du moteur défectueux.",
      "Fourniture et pose d'un moteur de volet roulant neuf de marque Somfy.",
      "Réglage des fins de course.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "SE5-9": {
    travaux: [
      "Dépose du moteur défectueux.",
      "Fourniture et pose d'un moteur de volet roulant grand format neuf de marque Somfy.",
      "Réglage des fins de course.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "SE5-14": {
    travaux: [
      "Dépose du tablier et de l'axe défectueux.",
      "Fourniture et pose d'un axe neuf, repose du tablier.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "SE5-15": {
    travaux: [
      "Dépose du tablier et de l'axe défectueux.",
      "Fourniture et pose d'un axe neuf (plus de 2 m), repose du tablier.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  "ME5-21": tablier("de volet roulant de fenêtre"),
  "ME5-22": tablier("PVC de porte-fenêtre"),
  "ME5-23": tablier("PVC de porte-fenêtre"),
  "ME5-26": tablier("PVC de porte-fenêtre"),
  "ME5-27": tablier("PVC de porte-fenêtre"),
  "ME5-31": tablier("aluminium de fenêtre"),
  "ME5-32": tablier("aluminium de porte-fenêtre"),
  "ME5-33": tablier("aluminium de porte-fenêtre"),
  "ME5-36": tablier("aluminium de porte-fenêtre"),
  "ME5-37": tablier("aluminium de porte-fenêtre"),
  "ME2-10": {
    travaux: [
      "Dépose de l'arrêt de volet cassé, fourniture et pose d'un arrêt neuf.",
    ],
    equipement: "volet",
  },
  "ME2-11": {
    travaux: [
      "Dépose de l'arrêt de volet articulé cassé, fourniture et pose d'un arrêt neuf.",
    ],
    equipement: "volet",
  },
  // ---- Erilia : fenêtres
  "ME2-6": remiseEnJeuOuvrant("de la fenêtre"),
  "SE3-16": {
    travaux: [
      "Dépose de la crémone défectueuse, fourniture et pose d'une crémone neuve, réglage des gâches.",
    ],
    essai: ESSAI_OUVRANT,
    equipement: "fenetre",
  },
  "SE3-13": fourniture("poignée", "porte", ESSAI_OUVRANT, true),
  "ME-313": fourniture("poignée", "porte", ESSAI_OUVRANT, true),
  "ME2-3": {
    travaux: [
      "Création d'une entrée d'air : dépose du profil, perçage et fraisage du profil de part en part pour créer le passage d'air.",
      "Ébavurage des découpes et nettoyage des surfaces.",
      "Fourniture et pose d'une grille d'entrée d'air autoréglable côté intérieur et d'une grille simple côté extérieur.",
      "Repose et refixation du profil, contrôle de la fixation des grilles.",
    ],
    equipement: "fenetre",
  },
  "SE2-8": {
    travaux: [
      "Reprise des joints au silicone en périphérie de l'ouvrant ({q} ML).",
    ],
    equipement: "fenetre",
  },
  "SE2-9": {
    travaux: [
      "Reprise des joints au silicone en périphérie de la menuiserie ({q} ML).",
    ],
    equipement: "fenetre",
  },
  "SE2-3": {
    travaux: ["Mise en sécurité du vitrage cassé ({q} m2)."],
    equipement: "fenetre",
  },
  "SE4-21": {
    travaux: ["Démastiquage et mastiquage du vitrage ({q} ML)."],
    equipement: "fenetre",
  },
  // ---- Erilia : portes et serrures
  "SE2-5": remiseEnJeuOuvrant("de la porte"),
  "SE2-4-4": {
    travaux: [
      "Révision complète de la porte de garage, réglage, ajustage et graissage des ferrures.",
    ],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
    remiseEnJeu: true,
  },
  "SE2-1": {
    travaux: ["Ouverture de la porte, remise en service de la fermeture."],
    equipement: "porte",
  },
  "SE2-2-1": {
    travaux: [
      "Ouverture de la porte blindée, remise en service de la fermeture.",
    ],
    equipement: "porte",
  },
  "SE2-2-2": {
    travaux: [
      "Ouverture de la porte blindée, remise en service de la fermeture.",
    ],
    equipement: "porte",
  },
  "SE2-2-3": {
    travaux: [
      "Ouverture de la porte blindée, remise en service de la fermeture.",
    ],
    equipement: "porte",
  },
  "SE5-2": fourniture("cylindre", "porte"),
  "SE5-3": fourniture("cylindre à clé microbille", "porte"),
  "SE5-8": fourniture("cylindre à larder", "porte"),
  "SE5-4": fourniture("jeu de cylindres IZIS", "porte"),
  "SE5-5": fourniture("jeu de cylindres KEZO", "porte"),
  "SE5-6": fourniture("jeu de cylindres FICHET", "porte"),
  "SE5-7": fourniture("jeu de cylindres LAPERCHE", "porte"),
  "SE3-26": {
    travaux: [
      "Dépose de la serrure défectueuse, fourniture et pose d'une serrure 3 points A2P**.",
      "Réglage des gâches.",
    ],
    essai: "Essais d'ouverture, de fermeture et de verrouillage des 3 points.",
    equipement: "porte",
  },
  "SE5-10": {
    travaux: [
      "Dépose du bloc serrure existant défectueux.",
      "Fourniture et remplacement du bloc serrure FICHET Sans Souci A2P**.",
      "Réhaussement et remise en jeu complète de la porte palière.",
      "Ajustage et réglage de la fermeture.",
    ],
    essai: "Contrôle du bon fonctionnement de l'ensemble.",
    equipement: "porte",
  },
  "SE3-2B": {
    travaux: ["Fourniture de {q} clé{s} supplémentaire{s} A2P deux étoiles."],
    equipement: "porte",
  },
  "SE3-2A": {
    travaux: ["Reproduction de {q} clé{s} A2P une étoile."],
    equipement: "porte",
  },
  "SE3-2C": {
    travaux: ["Reproduction de {q} clé{s} européenne{s}."],
    equipement: "porte",
  },
  "SE3-2D": {
    travaux: ["Reproduction de {q} clé{s} de boîte aux lettres."],
    equipement: "porte",
  },
  "SE3-2E": {
    travaux: ["Reproduction de {q} clé{s}."],
    equipement: "porte",
  },
  "SE5-12": {
    travaux: [
      "Dépose du coffre de serrure défectueux, fourniture et pose d'un coffre 3 points TESA.",
    ],
    essai: ESSAI_OUVRANT,
    equipement: "porte",
  },
  "SE3-23": fourniture(
    "serrure bec de cane",
    "porte",
    "Essais d'ouverture et de fermeture.",
    true,
  ),
  "SE3-14": {
    travaux: ["Fourniture et pose d'un Riv Bloc."],
    essai: ESSAI_OUVRANT,
    equipement: "porte",
  },
  "SE3-25": {
    travaux: [
      "Dépose de la serrure hors service, fourniture et pose d'une serrure de sûreté neuve.",
    ],
    essai: "Essais de verrouillage.",
    equipement: "porte",
  },
  "SE3-311": {
    travaux: [
      "Fourniture et pose d'une serrure neuve sur le portillon de boîte aux lettres.",
    ],
    equipement: "porte",
  },
  "SE3-313": {
    travaux: ["Fourniture et pose d'un portillon de boîte aux lettres neuf."],
    equipement: "porte",
  },
  "SE3-22": {
    travaux: [
      "Dépose de la ventouse défectueuse, fourniture et pose d'une ventouse électrique neuve.",
      "Raccordement et essais de fonctionnement avec l'interphone.",
    ],
    equipement: "porte",
  },
  "ME6-13": {
    travaux: ["Dépose de la porte, détalonnage, repose et réglage."],
    equipement: "porte",
  },
  "ME6-3C": {
    travaux: ["Dépose de la porte palière, détalonnage, repose et réglage."],
    equipement: "porte",
  },
  "SE3-1C": fourniture(
    "ferme-porte",
    "porte",
    "Réglage de la vitesse de fermeture et essais.",
  ),
  "SE3-1D": fourniture(
    "ferme-porte",
    "porte",
    "Réglage de la vitesse de fermeture et essais.",
  ),
  "SE3-1F": fourniture(
    "ferme-porte",
    "porte",
    "Réglage de la vitesse de fermeture et essais.",
  ),
  "SE3-1H": {
    travaux: ["Fourniture et pose d'une butée de porte."],
    equipement: "porte",
  },
  "SE3-12": {
    travaux: ["Fourniture et pose d'un judas optique."],
    equipement: "porte",
  },
  "SE3-21": {
    travaux: ["Fourniture et pose d'un verrou haute sécurité."],
    essai: "Essais de verrouillage.",
    equipement: "porte",
  },
  "SE5-16": {
    travaux: ["Fourniture et pose d'un verrou à bouton clé plate."],
    essai: "Essais de verrouillage.",
    equipement: "porte",
  },
  "SE3-15": {
    travaux: ["Fourniture et pose d'une barre anti-panique."],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
  },
  // ---- Erilia : parties communes
  "SE3-413": {
    travaux: ["Refixation de la main courante ({q} ML)."],
    essai: "Contrôle de la solidité de l'ensemble.",
  },
  "SE3-414": {
    travaux: ["Renforcement du garde-corps / de la clôture ({q} ML)."],
    essai: "Contrôle de la solidité de l'ensemble.",
  },
  "SE3-411": {
    travaux: ["Révision de la pelle du vide-ordures."],
  },
  "SE3-422": {
    travaux: ["Pliage, façonnage et pose d'un habillage tôlé ({q} m2)."],
  },
  "SE4-46": {
    travaux: ["Remplacement de lame de rideau métallique ({q} ML)."],
    equipement: "porte",
  },
  // ---- Erilia : menuiserie intérieure, quincaillerie, réparations
  "ME6-11": {
    travaux: [
      "Révision et remise en jeu de la menuiserie intérieure, remplacement des pièces usées, ajustage et réglage.",
    ],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
    remiseEnJeu: true,
  },
  "ME6-12": fourniture(
    "serrure de placard",
    "porte",
    "Essais d'ouverture et de fermeture.",
    true,
  ),
  "ME6-23": {
    travaux: [
      "Fourniture et pose d'une porte de placard coulissante 2 battants.",
    ],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
  },
  "ME6-27": {
    travaux: ["Fourniture et pose de rails de guidage de porte de placard."],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
  },
  "SE2-7": {
    travaux: ["Refixation de quincaillerie ({q} pièce{s})."],
  },
  // ---- CDC Habitat
  MIN309: {
    travaux: [
      "Dépose de la serrure défectueuse, fourniture et pose d'une serrure 3 points à mortaiser (canon conservé).",
      "Réglage des gâches.",
    ],
    essai: "Essais d'ouverture, de fermeture et de verrouillage des 3 points.",
    equipement: "porte",
  },
  FER137: {
    travaux: ["Remplacement de {q} lame{s} PVC endommagée{s} du tablier."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  FER201: {
    travaux: [
      "Dépose du treuil défectueux, fourniture et pose d'un treuil Bubendorff VR neuf.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  FER303: {
    travaux: [
      "Révision du volet roulant : remise en jeu, réglage et équilibrage.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
    remiseEnJeu: true,
  },
  FER031: {
    travaux: ["Déblocage du tablier du volet roulant."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  FER161: {
    travaux: [
      "Dépose du moteur défectueux, fourniture et pose d'un moteur de volet roulant neuf de marque Somfy, réglage des fins de course.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  FER162: {
    travaux: [
      "Fourniture et pose d'un axe de volet roulant électrique avec moteur Somfy, réglage des fins de course.",
    ],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  FER140: {
    travaux: ["Fourniture et pose d'un axe et mécanisme de volet roulant."],
    essai: ESSAI_VOLET,
    equipement: "volet",
  },
  MEX116: {
    travaux: ["Remplacement des paumelles ({q} vantail/vantaux)."],
    essai: ESSAI_OUVRANT,
    equipement: "fenetre",
  },
  MEX102: {
    travaux: ["Révision de la fenêtre PVC, recalage du vitrage."],
    essai: ESSAI_OUVRANT,
    equipement: "fenetre",
    remiseEnJeu: true,
  },
  MEX132: {
    travaux: ["Reprise du joint d'étanchéité entre dormant et maçonnerie."],
    equipement: "fenetre",
  },
  MEX131: {
    travaux: ["Remplacement des joints à lèvre ouvrant / dormant."],
    equipement: "fenetre",
  },
  // ---- Batigère
  UD4F0010: {
    travaux: ["Ouverture de la porte non blindée."],
    equipement: "porte",
  },
  UD4F0020: {
    travaux: ["Ouverture de la porte blindée."],
    equipement: "porte",
  },
  D0C10105: fourniture("demi-cylindre de porte de garage", "porte"),
  D0C10106: fourniture(
    "serrure de porte de garage",
    "porte",
    ESSAI_OUVRANT,
    true,
  ),
  UI4B0240: fourniture("cylindre européen (3 clés)", "porte"),
  UI4B0250: fourniture("cylindre A2P*", "porte"),
  UI4B0220: fourniture("cylindre sur organigramme", "porte"),
  UD4G0010: {
    travaux: ["Révision de la porte de garage, réglage, ajustage."],
    essai: "Essais d'ouverture et de fermeture.",
    equipement: "porte",
    remiseEnJeu: true,
  },
};

/** Codes sans étape de travaux (déplacement, heures). */
const SANS_TEXTE = new Set(["SE1-4", "ME1-4", "SE1-1", "ME1-1", "TVA"]);

const DEPLACEMENTS = ["SE1-4", "ME1-4"];
const REMISES_EN_JEU = [
  "ME2-6",
  "ME2-7",
  "ME6-11",
  "SE2-5",
  "SE2-6",
  "SE2-4-1",
  "SE2-4-2",
  "SE2-4-3",
  "SE2-4-4",
  "SE2-4-5",
  "SE2-4-6",
];
const HEURES = ["SE2-A", "SE2-B", "SE2-C", "SE1-1", "ME2-8", "ME2-9"];
const LAMES = ["ME5-71", "ME5-61"];
const TABLIERS_VOLETS = [
  "ME5-21",
  "ME5-22",
  "ME5-23",
  "ME5-24",
  "ME5-25",
  "ME5-26",
  "ME5-27",
  "ME5-31",
  "ME5-32",
  "ME5-33",
  "ME5-34",
  "ME5-35",
  "ME5-36",
  "ME5-37",
];
/** Seuil du déplacement Erilia (€ HT, sans le déplacement). */
const SEUIL_DEPLACEMENT = 300;

const codeOf = (l: Pick<ReportLine, "code">) =>
  (l.code ?? "").trim().toUpperCase();

const isStopPark = (l: ReportLine) =>
  /stop.?park/.test(normalizeSearch(l.designation));

function quantite(l: ReportLine): string {
  const q = Number(l.quantite) || 1;
  return String(q).replace(".", ",");
}

function remplir(s: string, l: ReportLine): string {
  const q = Number(l.quantite) || 1;
  return s.replaceAll("{q}", quantite(l)).replaceAll("{s}", q > 1 ? "s" : "");
}

/** Texte type de la ligne (null pour déplacement / heures). */
function texteDe(l: ReportLine): TexteType | null {
  const code = codeOf(l);
  if (SANS_TEXTE.has(code)) return null;
  if (isStopPark(l))
    return {
      travaux: [
        "Fourniture et pose d'un stop-park neuf.",
        "Fixation du stop-park au sol par scellement chimique, avec tiges filetées et écrous.",
      ],
      essai: "Essais d'ouverture et de fermeture.",
    };
  const t = TEXTES_TYPES[code];
  if (t) return t;
  if (HEURES.includes(code)) return null;
  const d = l.designation.trim().replace(/\.$/, "");
  return d ? { travaux: [`${d}.`] } : null;
}

const GRAISSAGE: Record<Equipement, string> = {
  volet: "du volet roulant",
  fenetre: "de la fenêtre",
  porte: "de la porte",
  autre: "des parties mobiles",
};

const RESULTAT: Record<Equipement, string> = {
  volet: "Volet roulant de nouveau fonctionnel.",
  fenetre: "La fenêtre s'ouvre, se ferme et se verrouille normalement.",
  porte: "La porte s'ouvre, se ferme et se verrouille normalement.",
  autre: "Équipement remis en état de fonctionnement.",
};

interface CompteRenduEntree {
  lignes: ReportLine[];
  /** Objet du bon (« volet roulant de la chambre ») ; vide = à compléter */
  objet?: string;
  etatIntervention?: "terminee" | "a_reprendre";
  resteAFaire?: string;
}

/** « Poignée porte-fenêtre arrachée » → « poignée … » (pas les sigles : « VR », « BAL ») */
function objetCR(o: string | undefined): string {
  const brut = o?.trim().replace(/\.$/, "") ?? "";
  if (!brut) return "………";
  return /^\p{Lu}\p{Ll}/u.test(brut)
    ? brut[0].toLowerCase() + brut.slice(1)
    : brut;
}

function finCR(e: CompteRenduEntree, principal: Equipement): string {
  return e.etatIntervention === "a_reprendre"
    ? `Intervention à reprendre${e.resteAFaire?.trim() ? ` : ${e.resteAFaire.trim().replace(/\.$/, "")}` : ""}.`
    : `${RESULTAT[principal]} Intervention terminée, sans réserve.`;
}

/** Équipement principal des lignes (volet, fenêtre, porte, sinon « autre »). */
function equipementPrincipal(lignes: ReportLine[]): Equipement {
  const equipements = lignes
    .map((l) => texteDe(l)?.equipement)
    .filter((q): q is Equipement => !!q);
  return (
    (["volet", "fenetre", "porte"] as const).find((q) =>
      equipements.includes(q),
    ) ?? "autre"
  );
}

/* ------------------------------------------------------------------ */
/* Compte-rendu corrigé par le bureau, repris pour les mêmes codes     */
/* ------------------------------------------------------------------ */

/**
 * Clé du modèle : bailleur + codes BPU qui écrivent du texte (sans déplacement ni heures),
 * triés, sans doublon. null s'il n'y a aucun code, ou une ligne sans code (texte libre).
 */
export function cleModeleCR(
  bailleur: string | undefined,
  lignes: ReportLine[],
): { id: string; codes: string[] } | null {
  const utiles = lignes.filter((l) => {
    const c = codeOf(l);
    return (
      !SANS_TEXTE.has(c) && !HEURES.includes(c) && !DEPLACEMENTS.includes(c)
    );
  });
  if (!utiles.length || utiles.some((l) => !codeOf(l))) return null;
  const codes = [...new Set(utiles.map(codeOf))].sort();
  const b =
    normalizeSearch(bailleur).replace(/[^a-z0-9]+/g, "-") || "sans-bailleur";
  return {
    id: `${b}__${codes.join("+")}`.replace(/[/.#$[\]]/g, "_"),
    codes,
  };
}

/** Le modèle qui correspond aux codes choisis, ou null. */
export function modelePour(
  bailleur: string | undefined,
  lignes: ReportLine[],
  modeles: readonly ModeleCompteRendu[] | null | undefined,
): ModeleCompteRendu | null {
  const cle = cleModeleCR(bailleur, lignes);
  if (!cle || !modeles?.length) return null;
  return modeles.find((m) => m.id === cle.id) ?? null;
}

/**
 * Texte corrigé → modèle : l'objet du bon devient « {objet} » et la phrase de fin
 * (terminée / à reprendre) « {fin} », pour resservir sur un autre bon.
 */
export function versModeleCR(texte: string, e: CompteRenduEntree): string {
  let t = texte.trim();
  const fin = finCR(e, equipementPrincipal(e.lignes));
  if (t.endsWith(fin)) t = `${t.slice(0, -fin.length)}{fin}`;
  const objet = objetCR(e.objet);
  if (objet !== "………" && t.includes(objet)) t = t.split(objet).join("{objet}");
  return t;
}

/** Modèle → texte de ce bon (objet et phrase de fin de ce bon). */
function depuisModeleCR(texte: string, e: CompteRenduEntree): string {
  return texte
    .split("{objet}")
    .join(objetCR(e.objet))
    .split("{fin}")
    .join(finCR(e, equipementPrincipal(e.lignes)));
}

/**
 * Compte-rendu complet : « Intervention sur … », travaux réalisés (texte type
 * de chaque code), graissage, nettoyage, résultat. Le constat et les codes
 * sont dans leurs propres rubriques de l'attestation.
 */
export function compteRenduAuto(
  e: CompteRenduEntree,
  modele?: Pick<ModeleCompteRendu, "texte"> | null,
): string {
  if (modele) return depuisModeleCR(modele.texte, e);
  const textes = e.lignes
    .map((l) => ({ l, t: texteDe(l) }))
    .filter((x): x is { l: ReportLine; t: TexteType } => x.t !== null);
  // Fournitures d'abord, remises en jeu ensuite, essais à la fin.
  const ordonnes = [
    ...textes.filter((x) => !x.t.remiseEnJeu),
    ...textes.filter((x) => x.t.remiseEnJeu),
  ];
  const etapes: string[] = [];
  const essais: string[] = [];
  for (const { t } of ordonnes)
    for (const s of t.preparation ?? [])
      if (!etapes.includes(s)) etapes.push(s);
  for (const { l, t } of ordonnes) {
    for (const s of t.travaux) {
      const r = remplir(s, l);
      if (!etapes.includes(r)) etapes.push(r);
    }
    if (t.essai && !essais.includes(t.essai)) essais.push(t.essai);
  }
  const principal = equipementPrincipal(e.lignes);
  const objet = objetCR(e.objet);
  const lignes = [
    ...etapes,
    ...essais,
    `Graissage complet ${GRAISSAGE[principal]}.`,
    "Nettoyage de la zone d'intervention avant le départ.",
  ];
  const fin = finCR(e, principal);
  return [
    `Intervention sur ${objet}.`,
    "",
    "Travaux réalisés :",
    ...lignes.map((s) => `- ${s}`),
    "",
    fin,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Contrôles des codes (Erilia)                                         */
/* ------------------------------------------------------------------ */

interface Controle {
  id: string;
  message: string;
  /** Code à ajouter (pris dans le BPU) ou à retirer pour corriger */
  ajouter?: { code: string; quantite?: number };
  retirer?: string;
}

const isErilia = (bailleur: string | undefined) =>
  normalizeSearch(bailleur) === "erilia";

const isAncien = (bpu: Pick<Bpu, "id" | "nom"> | null | undefined) =>
  !!bpu && /ancien/.test(normalizeSearch(bpu.id, bpu.nom));

/** Total HT des lignes, sans le déplacement. */
function totalSansDeplacement(lignes: ReportLine[]): number {
  return lignes
    .filter((l) => !DEPLACEMENTS.includes(codeOf(l)))
    .reduce((s, l) => s + lineTotalHT(l), 0);
}

/** Règles de chiffrage Erilia à vérifier sur les codes choisis. */
export function controlesCodes(
  lignes: ReportLine[],
  bailleur: string | undefined,
  bpu?: Pick<Bpu, "id" | "nom"> | null,
): Controle[] {
  if (!isErilia(bailleur) || !lignes.length) return [];
  const ancien = isAncien(bpu);
  const codes = lignes.map(codeOf);
  const has = (c: string) => codes.includes(c);
  const hasAny = (cs: string[]) => cs.some(has);
  const out: Controle[] = [];

  if (hasAny(LAMES) && !hasAny(["ME2-7", "SE2-6"]))
    out.push({
      id: "lames",
      message:
        "Lames de volet remplacées : il faut aussi la remise en jeu du volet (ME2-7).",
      ajouter: { code: "ME2-7" },
    });

  const nbCremones = lignes
    .filter((l) => codeOf(l) === "SE3-16")
    .reduce((s, l) => s + (Number(l.quantite) || 1), 0);
  if (nbCremones && !hasAny([...REMISES_EN_JEU, "SE2-C"])) {
    const code = ancien ? "SE2-5" : "ME2-6";
    out.push({
      id: "cremone",
      message: `Crémone remplacée : il faut aussi la remise en jeu de la fenêtre (${code}${ancien ? "" : " ; SE2-5 au m2 si l'ouvrant est métallique"}), une par crémone.`,
      ajouter: { code, quantite: nbCremones },
    });
  }

  if (hasAny(REMISES_EN_JEU)) {
    const heures = HEURES.filter(has);
    if (heures.length)
      out.push({
        id: "heures",
        message: `Remise en jeu : pas d'heures en plus. Retirer ${heures.join(", ")} (le réglage et l'ajustage sont compris).`,
        retirer: heures[0],
      });
  }

  if (hasAny(TABLIERS_VOLETS) && has("ME2-7"))
    out.push({
      id: "tablier",
      message:
        "Tablier ou volet complet remplacé : jamais de remise en jeu ME2-7 en plus.",
      retirer: "ME2-7",
    });

  const fichet = lignes.find((l) => codeOf(l) === "SE5-10");
  const cles = lignes.find((l) => codeOf(l) === "SE3-2B");
  if (fichet && (!cles || (Number(cles.quantite) || 0) < 2))
    out.push({
      id: "fichet",
      message:
        "Serrure Fichet Sans Souci : ajouter 2 clés A2P deux étoiles (SE3-2B x2).",
      ajouter: { code: "SE3-2B", quantite: 2 },
    });
  if (has("SE3-2A") && has("SE5-10"))
    out.push({
      id: "fichet-cle",
      message: "Clés Fichet : A2P deux étoiles (SE3-2B), jamais SE3-2A.",
      retirer: "SE3-2A",
    });

  if (has("SE3-24"))
    out.push({
      id: "tubulaire",
      message:
        "Serrure de porte de garage ou serrure PTT : SE3-25, jamais SE3-24.",
    });

  if (hasAny(["ME5-13", "SE5-9"]) && has("ME5-14"))
    out.push({
      id: "telecommande",
      message:
        "Moteur Somfy : la télécommande est comprise dans le prix du moteur (pas de ME5-14).",
      retirer: "ME5-14",
    });

  // Déplacement
  const dep = ancien ? "ME1-4" : "SE1-4";
  const depPresent = DEPLACEMENTS.find(has);
  const jamais = lignes.some(isStopPark) || has("ME2-3");
  const total = totalSansDeplacement(lignes);
  const autres = lignes.some((l) => !DEPLACEMENTS.includes(codeOf(l)));
  if (depPresent && jamais)
    out.push({
      id: "deplacement",
      message: `Pas de déplacement pour un stop-park ou une entrée d'air : retirer ${depPresent}.`,
      retirer: depPresent,
    });
  else if (depPresent && total > SEUIL_DEPLACEMENT)
    out.push({
      id: "deplacement",
      message: `Plus de ${SEUIL_DEPLACEMENT} € HT sans le déplacement : retirer ${depPresent}.`,
      retirer: depPresent,
    });
  else if (!depPresent && !jamais && autres && total <= SEUIL_DEPLACEMENT)
    out.push({
      id: "deplacement",
      message: `${SEUIL_DEPLACEMENT} € HT ou moins : ajouter le déplacement ${dep}.`,
      ajouter: { code: dep },
    });
  else if (depPresent && depPresent !== dep)
    out.push({
      id: "deplacement-code",
      message: `Déplacement : ${dep} avec ce BPU, pas ${depPresent}.`,
      retirer: depPresent,
      ajouter: { code: dep },
    });

  return out;
}

/** La correction peut-elle se faire d'un toucher (code à ajouter présent dans le BPU) ? */
export function corrigeable(
  c: Controle,
  lignes: ReportLine[],
  bpu: Pick<Bpu, "lignes"> | null | undefined,
): boolean {
  if (!c.ajouter) return !!c.retirer;
  const code = c.ajouter.code;
  return (
    lignes.some((l) => codeOf(l) === code) ||
    !!bpu?.lignes.some((x) => x.code.toUpperCase() === code)
  );
}

/** Applique la correction d'un contrôle (ligne ajoutée depuis le BPU, ou retirée). */
export function appliquerControle(
  lignes: ReportLine[],
  c: Controle,
  bpu: Pick<Bpu, "lignes"> | null | undefined,
): ReportLine[] {
  let out = lignes;
  if (c.retirer) {
    const r = c.retirer;
    out = out.filter((l) => codeOf(l) !== r);
  }
  if (c.ajouter) {
    const { code, quantite: q = 1 } = c.ajouter;
    const existante = out.findIndex((l) => codeOf(l) === code);
    if (existante >= 0)
      out = out.map((l, i) => (i === existante ? { ...l, quantite: q } : l));
    else {
      const b = bpu?.lignes.find((x) => x.code.toUpperCase() === code);
      if (!b) return out;
      out = [
        ...out,
        {
          code: b.code,
          designation: b.designation,
          quantite: q,
          unite: b.unite,
          prixUnitaireHT: b.prixHT ?? 0,
        },
      ];
    }
  }
  return out;
}
