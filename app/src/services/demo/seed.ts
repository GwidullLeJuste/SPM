/**
 * MODE DÉMO — données d'exemple 100 % inventées (noms, téléphones, adresses fictifs).
 * Les dates sont calculées par rapport au jour où les données sont créées.
 */
import { devinerTypesLieux } from "@/lib/types-lieux";
import { patchSuite } from "@/lib/suite-devis";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";

import { libelleBon, lienBon } from "@/lib/commandes";
import { computeDateEcheance } from "@/lib/dates";
import { computeTotals } from "@/lib/format";
import type {
  ReportVersion,
  Absence,
  Commande,
  Evenement,
  AccessCode,
  AppUser,
  Bailleur,
  Contact,
  ContactCategory,
  ContactPhone,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  LieuType,
  PaymentMethod,
  Report,
  ReportLine,
  WorkOrder,
  WorkOrderStatus,
  SuiteDevis,
  SemaineHeures,
} from "@/types/models";
import { plageAbsence, remplacerAssignes } from "@/lib/absences";
import {
  ajouterJours,
  idSemaine,
  joursDeLaSemaine,
  journeeNormale,
  lundiDe,
} from "@/lib/heures";

import { bonModelePath } from "./bon-modele-path";
import type { DemoState } from "./store";

export const DEMO_UIDS = {
  admin: "demo-admin",
  secretaire: "demo-secretaire",
  secretaire2: "demo-secretaire-2",
  /** Ludwig : technicien */
  ouvrier1: "demo-ouvrier-1",
  /** Romain : technicien */
  ouvrier2: "demo-ouvrier-2",
} as const;

const AVIS_DEMO: { note: number; texte?: string }[] = [
  { note: 5, texte: "Très rapide et soigné, merci." },
  { note: 4 },
  { note: 5, texte: "Technicien ponctuel et aimable." },
  { note: 3, texte: "Travail correct, mais rendez-vous décalé." },
];
const SUITES_DEMO: (SuiteDevis | null)[] = [
  "accepte",
  null,
  "travaux_faits",
  "refuse",
  null,
  "facture",
  "paye",
];

const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** Texte de recherche normalisé (minuscules, sans accents). */
export function normalizeSearch(
  ...parts: (string | undefined | null)[]
): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Générateur pseudo-aléatoire reproductible (mêmes exemples à chaque création). */
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) =>
      min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}

/** Signature dessinée inventée (trait SVG), comme celles faites au doigt dans l'appli. */
function fakeSignature(r: ReturnType<typeof rng>): string {
  let x = 20;
  let d = `M${x} ${r.int(40, 70)}`;
  for (let i = 0; i < 5; i++) {
    const nx = x + r.int(35, 55);
    d += ` Q${x + r.int(10, 25)} ${r.int(5, 100)} ${nx} ${r.int(30, 80)}`;
    x = nx;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="110" viewBox="0 0 320 110"><path d="${d}" fill="none" stroke="#111827" stroke-width="3" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* ---------------- Travaux types (codes et prix d'exemple) ---------------- */
const L = (
  code: string,
  designation: string,
  quantite: number,
  prixUnitaireHT: number,
  unite = "u",
): ReportLine => ({ code, designation, quantite, unite, prixUnitaireHT });
const DEP = () => L("DEP-1", "Déplacement", 1, 38, "forfait");
export type Travail = {
  objet: string;
  constat: string;
  travaux: string;
  lignes: () => ReportLine[];
  communes?: boolean;
  devis?: boolean;
  mesure?: string;
};
export const TRAVAUX: Travail[] = [
  {
    objet: "Serrure porte palière bloquée",
    constat: "Serrure de la porte palière bloquée, la clé ne tourne plus.",
    travaux: "Remplacement de la serrure 3 points et fourniture de 2 clés A2P.",
    lignes: () => [
      L("SE5-10", "Fourniture et pose serrure 3 points", 1, 245),
      L("SE3-2B", "Fourniture clé A2P", 2, 18),
      DEP(),
    ],
  },
  {
    objet: "Volet roulant chambre bloqué en position basse",
    constat: "Volet roulant de la chambre bloqué en bas, sangle effilochée.",
    travaux: "Remplacement de la sangle et de l’enrouleur, essais OK.",
    lignes: () => [
      L("ME5-20", "Fourniture et pose sangle", 1, 34),
      L("ME5-21", "Fourniture et pose enrouleur", 1, 58),
      DEP(),
    ],
    mesure: "Volet chambre",
  },
  {
    objet: "Remplacement moteur volet roulant séjour",
    constat: "Moteur du volet roulant du séjour hors service.",
    travaux:
      "Remplacement par un moteur Somfy radio avec télécommande, réglage des fins de course.",
    lignes: () => [
      L("VR3-5", "Fourniture et pose moteur radio + télécommande", 1, 312),
      L("ME2-7", "Remise en jeu", 1, 62),
      DEP(),
    ],
    devis: true,
    mesure: "Volet séjour",
  },
  {
    objet: "Crémone fenêtre séjour cassée",
    constat: "Crémone de la fenêtre du séjour cassée, l’ouvrant ne ferme plus.",
    travaux: "Fourniture et pose d’une crémone, réglage de l’ouvrant.",
    lignes: () => [L("SE2-8", "Fourniture et pose crémone", 1, 88), DEP()],
  },
  {
    objet: "Porte-fenêtre balcon difficile à fermer",
    constat: "Porte-fenêtre du balcon frotte, fermeture difficile.",
    travaux: "Remise en jeu de l’ouvrant et réglage des paumelles.",
    lignes: () => [L("ME2-7", "Remise en jeu menuiserie", 1, 62), DEP()],
  },
  {
    objet: "Ferme-porte hall d’entrée à remplacer",
    constat: "Ferme-porte du hall fuyard, la porte claque.",
    travaux: "Remplacement du ferme-porte (force 4) et réglage.",
    lignes: () => [
      L("SE4-12", "Fourniture et pose ferme-porte force 4", 1, 186),
      DEP(),
    ],
    communes: true,
    devis: true,
  },
  {
    objet: "Porte local poubelles ne ferme plus",
    constat: "Pêne de la serrure du local poubelles cassé.",
    travaux: "Remplacement de la serrure et de la gâche.",
    lignes: () => [L("SE3-25", "Fourniture et pose serrure", 1, 233), DEP()],
    communes: true,
  },
  {
    objet: "Fourniture de 3 clés boîte aux lettres",
    constat: "Perte des clés de boîte aux lettres.",
    travaux:
      "Remplacement de la serrure de boîte aux lettres et fourniture de 3 clés.",
    lignes: () => [
      L("SE3-311", "Fourniture et pose serrure boîte aux lettres", 1, 46),
      DEP(),
    ],
  },
  {
    objet: "Cylindre porte d’entrée à remplacer (perte de clés)",
    constat: "Perte des clés du logement, cylindre à remplacer.",
    travaux: "Remplacement du cylindre et fourniture de 3 clés.",
    lignes: () => [
      L("SE3-20", "Fourniture et pose cylindre", 1, 96),
      L("SE3-2B", "Fourniture clé", 1, 18),
      DEP(),
    ],
  },
  {
    objet: "Sangle volet roulant cassée",
    constat: "Sangle du volet roulant cassée, tablier en position basse.",
    travaux: "Remplacement de la sangle, essais OK.",
    lignes: () => [L("ME5-20", "Fourniture et pose sangle", 1, 34), DEP()],
    mesure: "Volet cuisine",
  },
  {
    objet: "Double cardan volet roulant cuisine",
    constat: "Double cardan du volet roulant de la cuisine cassé.",
    travaux: "Remplacement du double cardan et remise en jeu.",
    lignes: () => [
      L("ME5-14", "Fourniture et pose double cardan", 1, 52),
      L("ME2-7", "Remise en jeu", 1, 62),
      DEP(),
    ],
  },
  {
    objet: "Vitrage porte hall fissuré",
    constat: "Vitrage de la porte du hall fissuré, risque de coupure.",
    travaux: "Sécurisation puis remplacement du vitrage feuilleté.",
    lignes: () => [
      L("VI1-4", "Fourniture et pose vitrage feuilleté", 1, 214),
      DEP(),
    ],
    communes: true,
    devis: true,
  },
  {
    objet: "Porte de placard coulissante déraillée",
    constat: "Porte de placard sortie du rail, roulette cassée.",
    travaux: "Remplacement des roulettes et remise sur rail.",
    lignes: () => [L("ME3-2", "Remise en jeu porte de placard", 1, 48), DEP()],
  },
  {
    objet: "Changement de serrure après départ locataire",
    constat: "Logement libéré, changement de serrure demandé.",
    travaux: "Remplacement du cylindre et fourniture de 3 clés numérotées.",
    lignes: () => [L("SE3-20", "Fourniture et pose cylindre", 1, 96), DEP()],
  },
  {
    objet: "Poignée porte-fenêtre arrachée",
    constat: "Poignée de la porte-fenêtre arrachée.",
    travaux: "Fourniture et pose d’une poignée.",
    lignes: () => [L("SE2-4", "Fourniture et pose poignée", 1, 32), DEP()],
  },
  {
    objet: "Serrure PTT panneau boîtes aux lettres",
    constat: "Serrure PTT du panneau de boîtes aux lettres hors service.",
    travaux: "Remplacement de la serrure PTT.",
    lignes: () => [
      L("SE3-25", "Fourniture et pose serrure PTT", 1, 233),
      DEP(),
    ],
    communes: true,
  },
  {
    objet: "Entrée d’air fenêtre chambre",
    constat: "Absence d’entrée d’air sur la fenêtre de la chambre.",
    travaux: "Création d’une entrée d’air sur le dormant.",
    lignes: () => [L("ME2-3", "Création entrée d’air", 1, 74), DEP()],
  },
  {
    objet: "Volet battant à refixer",
    constat: "Gond du volet battant descellé.",
    travaux: "Rescellement des gonds et réglage du volet.",
    lignes: () => [L("ME4-1", "Rescellement gond", 2, 45), DEP()],
  },
  {
    objet: "Contrôle des ferme-portes (6 portes)",
    constat: "6 ferme-portes à contrôler, 2 hors service.",
    travaux: "Remplacement de 2 ferme-portes et réglage des 4 autres.",
    lignes: () => [
      L("SE4-12", "Fourniture et pose ferme-porte force 4", 2, 186),
      L("SE4-2", "Réglage ferme-porte", 4, 28),
      DEP(),
    ],
    communes: true,
    devis: true,
  },
  {
    objet: "Serrure portail piéton à changer",
    constat: "Serrure du portail piéton grippée.",
    travaux: "Remplacement de la serrure du portail.",
    lignes: () => [
      L("SE3-24", "Fourniture et pose serrure portail", 1, 198),
      DEP(),
    ],
    communes: true,
  },
  {
    objet: "Porte de garage basculante bloquée",
    constat: "Serrure de la porte de garage bloquée.",
    travaux: "Remplacement de la serrure de la porte de garage.",
    lignes: () => [L("SE3-25", "Fourniture et pose serrure", 1, 233), DEP()],
  },
  {
    objet: "Tablier volet roulant à remplacer",
    constat: "Lames du tablier cassées sur la moitié de la hauteur.",
    travaux: "Remplacement complet du tablier PVC.",
    lignes: () => [
      L("VR2-1", "Fourniture et pose tablier PVC", 2, 220, "m2"),
      DEP(),
    ],
    devis: true,
    mesure: "Volet chambre 2",
  },
  {
    objet: "Remise en état menuiseries avant relocation",
    constat: "Logement vide : menuiseries à reprendre avant relocation.",
    travaux: "Remise en jeu de 4 ouvrants, remplacement de 2 poignées.",
    lignes: () => [
      L("ME2-7", "Remise en jeu menuiserie", 4, 62),
      L("SE2-4", "Fourniture et pose poignée", 2, 32),
      DEP(),
    ],
    devis: true,
  },
  {
    objet: "Barre de seuil porte d’entrée décollée",
    constat: "Barre de seuil décollée, risque de chute.",
    travaux: "Refixation de la barre de seuil.",
    lignes: () => [L("ME1-2", "Fixation barre de seuil", 1, 41), DEP()],
  },
  {
    objet: "Garde-corps balcon à resserrer",
    constat: "Garde-corps du balcon avec du jeu.",
    travaux: "Resserrage et ajout de 2 fixations.",
    lignes: () => [L("MT1-5", "Reprise fixation garde-corps", 1, 125), DEP()],
    devis: true,
  },
];

/** Travail type d'un bon (d'après son objet). */
export function travailPour(objet: string): Travail | undefined {
  return TRAVAUX.find((t) => t.objet === objet);
}

export function buildSeed(): DemoState {
  const now = Date.now();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayIso = (offset: number) => iso(addDays(today, offset));
  const r = rng(20261212);

  /* ---------------- Utilisateurs ---------------- */
  const users: AppUser[] = [
    {
      uid: DEMO_UIDS.admin,
      email: "phillipe@spm-demo.fr",
      displayName: "Phillipe",
      role: "admin",
      phone: "06 00 00 10 01",
      color: "#1B5E20",
      active: true,
      createdAt: now - 400 * 86_400_000,
    },
    {
      uid: DEMO_UIDS.secretaire,
      email: "samantha@spm-demo.fr",
      displayName: "Samantha",
      role: "admin",
      afficheSecretaire: true,
      phone: "06 00 00 10 02",
      color: "#7B1035",
      active: true,
      createdAt: now - 300 * 86_400_000,
      invitedBy: DEMO_UIDS.admin,
    },
    {
      uid: DEMO_UIDS.secretaire2,
      email: "justine@spm-demo.fr",
      displayName: "Justine",
      role: "secretaire",
      phone: "06 00 00 10 03",
      color: "#00A89D",
      active: true,
      createdAt: now - 280 * 86_400_000,
      invitedBy: DEMO_UIDS.admin,
    },
    {
      uid: DEMO_UIDS.ouvrier1,
      email: "ludwig@spm-demo.fr",
      displayName: "Ludwig",
      role: "admin",
      technicien: true,
      phone: "06 00 00 10 04",
      color: "#FEBD17",
      active: true,
      createdAt: now - 250 * 86_400_000,
      invitedBy: DEMO_UIDS.admin,
    },
    {
      uid: DEMO_UIDS.ouvrier2,
      email: "romain@spm-demo.fr",
      displayName: "Romain",
      role: "ouvrier",
      phone: "06 00 00 10 05",
      color: "#9C4DDB",
      active: true,
      createdAt: now - 200 * 86_400_000,
      invitedBy: DEMO_UIDS.admin,
    },
  ];
  const TECHS = [DEMO_UIDS.ouvrier1, DEMO_UIDS.ouvrier2];
  const BUREAU = [DEMO_UIDS.admin, DEMO_UIDS.secretaire, DEMO_UIDS.secretaire2];
  const userName = (uid: string) =>
    users.find((u) => u.uid === uid)?.displayName ?? "";

  /* ---------------- Bailleurs ---------------- */
  const bailleurs: Bailleur[] = [
    { id: "erilia", nom: "Erilia", delaiDefautJours: 15 },
    { id: "cdc-habitat", nom: "CDC Habitat", delaiDefautJours: 10 },
    { id: "batigere", nom: "Batigère", delaiDefautJours: 15 },
  ];
  /* ---------------- Résidences (inventées) ---------------- */
  type Res = {
    nom: string;
    bailleur: string;
    rue: string;
    cp: string;
    ville: string;
    bats: string[];
    codes: AccessCode[];
    gardien?: string;
  };
  const RESIDENCES: Res[] = [
    {
      nom: "Les Mimosas",
      bailleur: "Erilia",
      rue: "12 avenue des Mimosas",
      cp: "06400",
      ville: "Cannes",
      bats: ["A", "B", "C"],
      codes: [
        { label: "Portail", code: "4821" },
        { label: "Bât A", code: "1957B" },
        { label: "Bât B", code: "2364A" },
      ],
      gardien: "06 00 00 41 01",
    },
    {
      nom: "Le Clos des Oliviers",
      bailleur: "Erilia",
      rue: "4 rue des Glycines",
      cp: "06110",
      ville: "Le Cannet",
      bats: ["1", "2"],
      codes: [{ label: "Portillon piéton", code: "7730" }],
    },
    {
      nom: "Les Jardins de la Croisette",
      bailleur: "Erilia",
      rue: "40 rue des Hortensias",
      cp: "06400",
      ville: "Cannes",
      bats: ["A", "B"],
      codes: [{ label: "Hall", code: "2210" }],
    },
    {
      nom: "La Pinède",
      bailleur: "Erilia",
      rue: "9 chemin de la Pinède",
      cp: "06220",
      ville: "Vallauris",
      bats: ["A", "B", "C", "D"],
      codes: [{ label: "Portail", code: "5530" }],
      gardien: "06 00 00 41 04",
    },
    {
      nom: "Le Belvédère",
      bailleur: "Erilia",
      rue: "2 boulevard du Belvédère",
      cp: "06150",
      ville: "Cannes La Bocca",
      bats: ["1"],
      codes: [{ label: "Entrée", code: "8802" }],
    },
    {
      nom: "Résidence Azur Parc",
      bailleur: "CDC Habitat",
      rue: "27 boulevard des Pins",
      cp: "06000",
      ville: "Nice",
      bats: ["A", "B", "C"],
      codes: [
        { label: "Hall A", code: "A1290" },
        { label: "Hall C", code: "C5512" },
        { label: "Parking", code: "0612" },
      ],
      gardien: "06 00 00 41 02",
    },
    {
      nom: "Les Terrasses du Port",
      bailleur: "CDC Habitat",
      rue: "8 quai des Pêcheurs",
      cp: "06600",
      ville: "Antibes",
      bats: ["1", "2"],
      codes: [{ label: "Entrée", code: "3348" }],
    },
    {
      nom: "Le Parc Fleuri",
      bailleur: "CDC Habitat",
      rue: "55 avenue des Fleurs",
      cp: "06200",
      ville: "Nice",
      bats: ["A", "B"],
      codes: [{ label: "Hall", code: "7104" }],
    },
    {
      nom: "Les Coteaux",
      bailleur: "CDC Habitat",
      rue: "3 traverse des Coteaux",
      cp: "06800",
      ville: "Cagnes-sur-Mer",
      bats: ["1", "2", "3"],
      codes: [{ label: "Portail", code: "1188" }],
    },
    {
      nom: "Domaine des Lavandes",
      bailleur: "Batigère",
      rue: "15 chemin des Lavandes",
      cp: "06130",
      ville: "Grasse",
      bats: ["A", "B"],
      codes: [{ label: "Portail véhicules", code: "9178" }],
    },
    {
      nom: "Les Hauts de Grasse",
      bailleur: "Batigère",
      rue: "3 montée des Orangers",
      cp: "06130",
      ville: "Grasse",
      bats: ["1", "2"],
      codes: [{ label: "Hall", code: "6620" }],
    },
    {
      nom: "Le Mas des Cigales",
      bailleur: "Batigère",
      rue: "21 route des Cigales",
      cp: "06250",
      ville: "Mougins",
      bats: ["A"],
      codes: [{ label: "Portail", code: "4407" }],
    },
    {
      nom: "Le Clos Saint-Roch",
      bailleur: "Batigère",
      rue: "11 rue des Amandiers",
      cp: "06300",
      ville: "Nice",
      bats: ["A", "B", "C"],
      codes: [{ label: "Hall", code: "1406" }],
      gardien: "06 00 00 41 06",
    },
  ];

  const PRENOMS = [
    "Nadia",
    "Patrick",
    "Laura",
    "Antoine",
    "Claire",
    "Rémi",
    "Elise",
    "Yanis",
    "Inès",
    "Bruno",
    "Sarah",
    "Hugo",
    "Odile",
    "Kevin",
    "Agnès",
    "Damien",
    "Fatima",
    "Mehdi",
    "Sylvie",
    "Jérôme",
    "Chloé",
    "Karim",
    "Martine",
    "Lucas",
    "Amina",
    "Gérard",
    "Léa",
    "Samir",
    "Josiane",
    "Thierry",
    "Manon",
    "Nabil",
    "Monique",
    "Olivier",
    "Sofia",
    "Didier",
  ];
  const NOMS = [
    "Lefèvre",
    "Morel",
    "Petit",
    "Garcia",
    "Roussel",
    "Fontaine",
    "Bernard",
    "Lambert",
    "Durand",
    "Chevalier",
    "Guerin",
    "Perrin",
    "Faure",
    "Robin",
    "Blanc",
    "Henry",
    "Martin",
    "Mercier",
    "Bonnet",
    "Girard",
    "André",
    "Lopez",
    "Fournier",
    "Rousseau",
    "Vincent",
    "Muller",
    "Lemoine",
    "Colin",
    "Benoit",
    "Marchal",
    "Renaud",
    "Brun",
    "Arnaud",
    "Giraud",
    "Leroy",
    "Moulin",
  ];
  const FEMININ = new Set([
    "Nadia",
    "Laura",
    "Claire",
    "Elise",
    "Inès",
    "Sarah",
    "Odile",
    "Agnès",
    "Fatima",
    "Sylvie",
    "Chloé",
    "Martine",
    "Amina",
    "Léa",
    "Josiane",
    "Manon",
    "Monique",
    "Sofia",
  ]);
  let telSeq = 1100;
  const telInvente = () => {
    telSeq += 1;
    return `06 00 00 ${String(Math.floor(telSeq / 100)).padStart(2, "0")} ${String(telSeq % 100).padStart(2, "0")}`;
  };
  const personne = () => {
    const p = r.pick(PRENOMS);
    return `${FEMININ.has(p) ? "Mme" : "M."} ${r.pick(NOMS)} ${p}`;
  };

  /* ---------------- Bons de travaux (environ 180 sur 4 mois) ---------------- */
  const workOrders: WorkOrder[] = [];
  const N = 180;
  for (let i = 0; i < N; i++) {
    const res = r.pick(RESIDENCES);
    const t = r.pick(TRAVAUX);
    const lieu: LieuType = t.communes
      ? "parties_communes"
      : t.objet.includes("relocation") || t.objet.includes("départ")
        ? "logement_vide"
        : "logement_occupe";
    const bat = r.pick(res.bats);
    const apt = r.int(1, 64);
    const etage = r.int(0, 5);
    const etageTxt = etage === 0 ? "RDC" : `Étage ${etage}`;
    // Adresse écrite comme le lecteur de bons la sort pour chaque modèle de bailleur
    const rue =
      lieu === "parties_communes"
        ? `${res.rue}, Bât ${bat}`
        : res.bailleur === "Erilia"
          ? `${res.rue}, Bât ${bat}, Esc 0${r.int(1, 4)}, ${etageTxt}, Apt ${apt}`
          : res.bailleur === "CDC Habitat"
            ? `${res.rue}, Bât ${bat}, Porte ${apt}, ${etageTxt}`
            : `${res.rue}, ${etageTxt}, Porte ${/^[A-Z]$/.test(bat) ? bat : "C"}${String(etage * 10 + (apt % 10)).padStart(3, "0")}`;
    // Émis entre il y a 120 jours et aujourd'hui (plus dense sur les dernières semaines)
    const emisIlYa = Math.floor(Math.pow(r.next(), 1.6) * 120);
    const bailleur = bailleurs.find((b) => b.nom === res.bailleur)!;
    const delai = r.chance(0.1) ? null : (bailleur.delaiDefautJours ?? 15);
    const dateEmission = dayIso(-emisIlYa);
    let status: WorkOrderStatus;
    if (emisIlYa > 45)
      status = r.pick([
        "facture",
        "paye",
        "termine",
        "termine",
        "annule",
      ] as const);
    else if (emisIlYa > 20)
      status = r.pick([
        "termine",
        "a_regulariser",
        "facture",
        "en_cours",
        "devis_a_faire",
        "a_planifier",
      ] as const);
    else
      status = r.pick([
        "a_planifier",
        "a_planifier",
        "planifie",
        "planifie",
        "planifie",
        "en_cours",
        "en_cours",
        "en_cours",
        "devis_a_faire",
        "termine",
      ] as const);
    if (t.devis && status === "a_planifier" && r.chance(0.5))
      status = "devis_a_faire";
    const tech = TECHS[i % 2 === 0 ? 0 : 1];
    let rdv: WorkOrder["rdv"] = null;
    const heure = r.pick([8, 8.5, 9, 10, 10.5, 11, 14, 14.5, 15, 16]);
    // Week-end : jour ouvré suivant, ou précédent pour ce qui est passé ou en cours
    // (une intervention « en cours » ne peut pas avoir commencé lundi prochain)
    const slotAt = (offset: number, versLePasse = offset < 0) => {
      const d = addDays(today, offset);
      while (d.getDay() === 0 || d.getDay() === 6)
        d.setDate(d.getDate() + (versLePasse ? -1 : 1));
      d.setHours(Math.floor(heure), (heure % 1) * 60, 0, 0);
      return {
        start: d.getTime(),
        end: d.getTime() + r.pick([1, 1.5, 2]) * 3_600_000,
      };
    };
    if (status === "planifie") rdv = slotAt(r.int(0, 18));
    // Interventions en cours : seulement aujourd'hui (les plus anciennes sont terminées)
    else if (status === "en_cours") {
      if (r.chance(0.25)) rdv = slotAt(0, true);
      else {
        status = "termine";
        rdv = slotAt(-r.int(1, 8));
      }
    } else if (status === "termine" || status === "facture")
      rdv = slotAt(-Math.max(1, Math.min(emisIlYa - 1, r.int(2, 14))));
    const assigned =
      status === "a_planifier" && r.chance(0.6)
        ? []
        : status === "annule"
          ? []
          : r.chance(0.12)
            ? [...TECHS]
            : [tech];
    const createdAt =
      addDays(today, -emisIlYa).getTime() + r.int(8, 17) * 3_600_000;
    const loc =
      lieu === "logement_occupe"
        ? { nom: personne(), telephone: telInvente() }
        : null;
    workOrders.push({
      id: `wo-${String(i + 1).padStart(3, "0")}`,
      // N° au format de chaque modèle : « BT 2026 141294 », « F01/Y16779 », « DT2026-1290 »
      numeroBon:
        res.bailleur === "Erilia"
          ? `BT ${dateEmission.slice(0, 4)} ${140_000 + i * 53 + r.int(0, 40)}`
          : res.bailleur === "CDC Habitat"
            ? `F01/Y${16_000 + i * 7 + r.int(0, 5)}`
            : `DT${dateEmission.slice(0, 4)}-${String(1000 + i * 5 + r.int(0, 4)).padStart(4, "0")}`,
      bailleur: res.bailleur,
      residence: res.nom,
      adresse: { rue, codePostal: res.cp, ville: res.ville },
      lieuType: lieu,
      locataire: loc,
      objet: t.objet,
      dateEmission,
      delaiJours: delai,
      dateEcheance: computeDateEcheance(dateEmission, delai),
      status,
      assignedTo: assigned,
      rdv,
      ...(r.chance(0.18)
        ? {
            notes: r.pick([
              "Locataire disponible le matin uniquement.",
              "Appeler 30 min avant.",
              "Code du hall dans l’annuaire.",
              "Chien dans le logement.",
              "Gardien présent jusqu’à 12 h.",
              "Prévoir l’échelle.",
            ]),
          }
        : {}),
      createdBy: r.pick(BUREAU),
      createdAt,
      updatedAt: createdAt,
    } as WorkOrder);
  }
  // Quelques urgences sans bon (appel ou SMS du gestionnaire)
  workOrders
    .filter(
      (w) =>
        w.lieuType === "parties_communes" &&
        ["planifie", "en_cours", "termine"].includes(w.status),
    )
    .slice(0, 4)
    .forEach((w) => {
      w.urgence = true;
      w.numeroBon = `URG-${w.dateEmission.replace(/-/g, "")}-${String(r.int(700, 1900)).padStart(4, "0")}`;
      w.notes = "Appel du gestionnaire : à sécuriser dans la journée.";
    });
  // Document d'origine : copie du modèle du bailleur, dessinée à l'ouverture (uploads.ts)
  workOrders.forEach((w) => {
    if (!w.urgence) w.sourceFilePath = bonModelePath(w);
  });
  // Le patron part aussi sur les chantiers : un rendez-vous à venir sur trois (sa « Ma journée »)
  const debutJour = new Date(today).setHours(0, 0, 0, 0);
  workOrders
    .filter((w) => w.rdv && w.rdv.start >= debutJour && w.assignedTo.length)
    .sort((a, b) => a.rdv!.start - b.rdv!.start)
    .forEach((w, i) => {
      if (i % 3 === 0) w.assignedTo = [...w.assignedTo, DEMO_UIDS.admin];
    });
  const travailDe = (w: WorkOrder) => TRAVAUX.find((t) => t.objet === w.objet)!;

  /* ---------------- Gestionnaires (inventés) ---------------- */
  const contacts: Contact[] = [];
  const addContact = (
    cat: ContactCategory,
    nom: string,
    sub: string,
    adresse: string,
    ville: string,
    tels: ContactPhone[],
    extra: Partial<Contact> = {},
  ) => {
    const c: Contact = {
      id: `ct-${String(contacts.length + 1).padStart(3, "0")}`,
      cat,
      nom,
      sub,
      adresse,
      ville,
      tels,
      codes: extra.codes ?? [],
      docs: extra.docs ?? [],
      searchText: "",
      createdAt: now - (400 - contacts.length) * 86_400_000,
      updatedAt: now - (400 - contacts.length) * 86_400_000,
      ...extra,
    };
    c.searchText = normalizeSearch(
      c.nom,
      c.sub,
      c.adresse,
      c.ville,
      c.bailleur,
      c.residence,
      ...c.tels.map((t) => t.numero.replace(/\s/g, "")),
      ...c.tels.map((t) => t.numero),
      ...c.codes.map((k) => `${k.label} ${k.code}`),
      ...c.docs.map((d) => d.numero),
    );
    contacts.push(c);
    return c.id;
  };
  const tel = (numero: string, label = "Appeler"): ContactPhone => ({
    label,
    numero,
  });
  const GEST: {
    nom: string;
    bailleur: string;
    agence: string;
    adresse: string;
    ville: string;
    tel: string;
    mail?: string;
  }[] = [
    {
      nom: "Céline Marchand",
      bailleur: "Erilia",
      agence: "Agence Cannes",
      adresse: "5 rue des Palmiers, 06400 Cannes",
      ville: "Cannes",
      tel: "06 00 00 31 01",
      mail: "c.marchand@exemple-bailleur.fr",
    },
    {
      nom: "Julie Mercier",
      bailleur: "Erilia",
      agence: "Agence Le Cannet",
      adresse: "30 boulevard des Acacias, 06110 Le Cannet",
      ville: "Le Cannet",
      tel: "06 00 00 31 05",
      mail: "j.mercier@exemple-bailleur.fr",
    },
    {
      nom: "David Moreau",
      bailleur: "CDC Habitat",
      agence: "Agence Nice",
      adresse: "18 avenue des Arts, 06000 Nice",
      ville: "Nice",
      tel: "06 00 00 31 02",
      mail: "d.moreau@exemple-bailleur.fr",
    },
    {
      nom: "Sandrine Lacroix",
      bailleur: "CDC Habitat",
      agence: "Agence Antibes",
      adresse: "6 place du Marché, 06600 Antibes",
      ville: "Antibes",
      tel: "06 00 00 31 07",
      mail: "s.lacroix@exemple-bailleur.fr",
    },
    {
      nom: "Aurélie Simon",
      bailleur: "Batigère",
      agence: "Antenne Grasse",
      adresse: "9 place des Tilleuls, 06130 Grasse",
      ville: "Grasse",
      tel: "06 00 00 31 03",
    },
    {
      nom: "Chloé Bernard",
      bailleur: "Batigère",
      agence: "Agence PACA",
      adresse: "1 boulevard des Essais, 06000 Nice",
      ville: "Nice",
      tel: "06 00 00 31 06",
      mail: "c.bernard@exemple-bailleur.fr",
    },
  ];
  const gestIds = GEST.map((g) =>
    addContact(
      "Gestionnaires",
      g.nom,
      `${g.bailleur} — ${g.agence}`,
      g.adresse,
      g.ville,
      [tel(g.tel)],
      { bailleur: g.bailleur, ...(g.mail ? { mail: g.mail } : {}) },
    ),
  );
  const gestPour = (bailleur: string, ville: string) => {
    const list = GEST.map((g, i) => ({ g, id: gestIds[i] })).filter(
      (x) => x.g.bailleur === bailleur,
    );
    return (list.find((x) => x.g.ville === ville) ?? list[0])?.id;
  };

  /* ---------------- Résidences ---------------- */
  const resIds: Record<string, string> = {};
  RESIDENCES.forEach((res) => {
    resIds[res.nom] = addContact(
      "Résidences",
      res.nom,
      `${res.bailleur} — ${res.bats.length > 1 ? `Bât ${res.bats.join(", ")}` : res.bats[0]}${res.gardien ? ", gardien sur place" : ""}`,
      `${res.rue}, ${res.cp} ${res.ville}`,
      res.ville,
      res.gardien ? [tel(res.gardien, "Gardien")] : [],
      {
        bailleur: res.bailleur,
        gestionnaireContactId: gestPour(res.bailleur, res.ville),
        codes: res.codes,
      },
    );
  });

  /* ---------------- Attestations & devis ---------------- */
  const reports: Report[] = [];
  const addReport = (
    wo: WorkOrder | null,
    type: "attestation" | "devis",
    status: Report["status"],
    joursAvant: number,
    author: string,
    extra: Partial<Report> = {},
  ) => {
    const t = wo ? travailDe(wo) : r.pick(TRAVAUX);
    const lignes = t.lignes();
    const { totalHT, totalTTC } = computeTotals(lignes, 10);
    const at = addDays(today, -joursAvant).getTime() + r.int(9, 18) * 3_600_000;
    const resv = wo
      ? RESIDENCES.find((x) => x.nom === wo.residence)
      : r.pick(RESIDENCES);
    const g = resv
      ? GEST[gestIds.indexOf(gestPour(resv.bailleur, resv.ville) ?? "")]
      : undefined;
    const fini = status !== "brouillon";
    const intervenant =
      type === "attestation" && TECHS.includes(author as (typeof TECHS)[number])
        ? {
            uid: author,
            nom: userName(author),
            image: fini ? fakeSignature(r) : null,
            signedAt: fini ? at : null,
          }
        : type === "attestation"
          ? {
              uid: TECHS[0],
              nom: userName(TECHS[0]),
              image: fini ? fakeSignature(r) : null,
              signedAt: fini ? at : null,
            }
          : null;
    const rep: Report = {
      id: `rep-${String(reports.length + 1).padStart(3, "0")}`,
      type,
      workOrderId: wo?.id ?? null,
      numeroBon: wo?.numeroBon ?? "",
      bailleur: wo?.bailleur ?? resv!.bailleur,
      residence: wo?.residence ?? resv!.nom,
      adresse: wo
        ? { ...wo.adresse }
        : {
            rue: `${resv!.rue}, Bât ${resv!.bats[0]}`,
            codePostal: resv!.cp,
            ville: resv!.ville,
          },
      lieuType: wo?.lieuType ?? "parties_communes",
      locataire: wo?.locataire ? { ...wo.locataire } : null,
      objet: wo?.objet ?? t.objet,
      ...(type === "attestation"
        ? devinerTypesLieux(wo?.objet ?? t.objet, wo?.endroit)
        : {}),
      dateIntervention: iso(addDays(today, -joursAvant)),
      constat: t.constat,
      travauxRealises: t.travaux,
      lignes,
      tauxTVA: 10,
      totalHT,
      totalTTC,
      photoPaths: [],
      status,
      authorId: author,
      createdAt: at - 3_600_000,
      updatedAt: at,
      ...(g
        ? {
            gestionnaire: {
              nom: g.nom,
              telephone: g.tel,
              role: "Gestionnaire" as const,
              ...(g.mail ? { mail: g.mail } : {}),
            },
          }
        : {}),
      ...(intervenant ? { intervenant } : {}),
      ...extra,
    } as Report;
    if (type === "attestation") {
      rep.etatIntervention = r.chance(0.88) ? "terminee" : "a_reprendre";
      if (rep.etatIntervention === "a_reprendre")
        rep.resteAFaire = r.pick([
          "Pièce en commande, retour prévu la semaine prochaine.",
          "Moteur de volet roulant à remplacer (radio), retour pour la pose.",
          "Peinture à reprendre après séchage.",
          "Accès au toit nécessaire, à planifier avec le gardien.",
        ]);
      if (r.chance(0.2))
        rep.defautsConstates = r.pick([
          "Rideau de la chambre déjà déchiré avant intervention.",
          "Carrelage du balcon fissuré (déjà présent).",
          "Peinture écaillée autour du cadre de porte.",
        ]);
      if (t.mesure && r.chance(0.7))
        rep.mesures = [
          {
            element: t.mesure,
            largeur: String(r.pick([80, 100, 120, 140, 160])),
            hauteur: String(r.pick([95, 115, 135, 215])),
            note: r.pick(["Coffre PVC", "Coffre alu", "Monobloc", ""]),
          },
        ];
      if (fini) {
        const loc = rep.locataire;
        rep.signature = loc
          ? {
              signataire: "locataire",
              nom: loc.nom,
              telephone: loc.telephone,
              image: fakeSignature(r),
              signedAt: at,
            }
          : {
              signataire: "gestionnaire",
              nom: g?.nom ?? "Gardien",
              qualite: "Gestionnaire",
              image: fakeSignature(r),
              signedAt: at,
            };
        // Un locataire sur deux laisse un avis (inventé)
        if (loc && reports.length % 2 === 0)
          rep.avisLocataire = AVIS_DEMO[reports.length % AVIS_DEMO.length];
      }
    } else {
      rep.numeroDevisN = 1000 + reports.length;
      rep.numeroDevis = `D${rep.numeroDevisN}`;
      rep.postes = [{ titre: rep.objet, description: t.travaux }];
      // Devis validés : réponses du bailleur variées (attente, accepté, refusé, payé…)
      if (rep.status !== "brouillon") {
        const suite = SUITES_DEMO[reports.length % SUITES_DEMO.length];
        if (suite) Object.assign(rep, patchSuite({}, suite, rep.updatedAt));
      }
      rep.lignes = rep.lignes.map((l) => ({ ...l, poste: 0 }));
      if (rep.locataire == null && wo == null) rep.objet = t.objet;
    }
    reports.push(rep);
    return rep;
  };
  const daysSince = (w: WorkOrder) =>
    Math.max(
      0,
      Math.round(
        (today.getTime() - (w.rdv?.start ?? w.createdAt)) / 86_400_000,
      ),
    );
  workOrders.forEach((w) => {
    const auteur = w.assignedTo[0] ?? TECHS[0];
    if (w.status === "termine")
      addReport(
        w,
        "attestation",
        r.chance(0.6) ? "envoye" : "finalise",
        daysSince(w),
        auteur,
      );
    else if (
      w.status === "facture" ||
      w.status === "paye" ||
      w.status === "a_regulariser"
    )
      addReport(w, "attestation", "envoye", daysSince(w), auteur);
    // En cours : rien de rédigé pour celles du jour ; une sur trois des jours passés
    // a déjà son attestation en brouillon
    else if (w.status === "en_cours" && daysSince(w) > 0 && r.chance(0.33))
      addReport(w, "attestation", "brouillon", daysSince(w), auteur);
    if (w.status === "devis_a_faire")
      addReport(
        w,
        "devis",
        r.chance(0.5) ? "brouillon" : "finalise",
        r.int(0, 10),
        r.pick([...TECHS, DEMO_UIDS.secretaire]),
      );
    else if (
      travailDe(w).devis &&
      (w.status === "facture" ||
        w.status === "paye" ||
        w.status === "termine") &&
      r.chance(0.5)
    )
      addReport(
        w,
        "devis",
        "envoye",
        daysSince(w) + r.int(5, 15),
        r.pick([...TECHS, DEMO_UIDS.secretaire2]),
      );
  });
  // Devis faits depuis l'annuaire (sans bon)
  for (let k = 0; k < 6; k++)
    addReport(
      null,
      "devis",
      r.pick(["brouillon", "finalise", "envoye"] as const),
      r.int(0, 40),
      r.pick([DEMO_UIDS.secretaire, DEMO_UIDS.secretaire2, DEMO_UIDS.ouvrier1]),
    );

  /* ---------------- Documents modifiés par le bureau (historique) ---------------- */
  // Une attestation de Romain et un devis déjà envoyés, corrigés ensuite par Samantha :
  // la version 2 est celle en cours, la version 1 reste dans l'historique.
  const reportVersions: ReportVersion[] = [];
  const corriges = [
    reports.find(
      (x) =>
        x.type === "attestation" &&
        x.status === "envoye" &&
        x.authorId === DEMO_UIDS.ouvrier2,
    ),
    reports.find((x) => x.type === "devis" && x.status === "envoye"),
  ].filter((x): x is Report => !!x);
  for (const rep of corriges) {
    const { id: _id, ...avant } = JSON.parse(JSON.stringify(rep)) as Report;
    const t1 = rep.updatedAt;
    const t2 = Math.min(t1 + 2 * 86_400_000, now - 3 * 3_600_000);
    const t3 = t2 + 12 * 60_000;
    rep.travauxRealises = `${rep.travauxRealises.trim()}\nPhotos avant et après jointes, contrôle fait avec le locataire.`;
    rep.revision = { n: 2, le: t3, parNom: userName(DEMO_UIDS.secretaire) };
    rep.valideLe = t3;
    rep.envoyeLe = t3 + 3_600_000;
    rep.updatedAt = t3 + 3_600_000;
    rep.updatedBy = DEMO_UIDS.secretaire;
    const { id: _id2, ...apres } = JSON.parse(JSON.stringify(rep)) as Report;
    const v = (
      n: number,
      data: Omit<Report, "id">,
      motif: ReportVersion["motif"],
      savedAt: number,
      savedBy: string,
    ) =>
      reportVersions.push({
        id: `ver-${rep.id}-${n}`,
        reportId: rep.id,
        data: { ...data, status: "finalise" },
        motif,
        savedAt,
        savedBy,
        savedByNom: userName(savedBy),
      });
    v(1, { ...avant, valideLe: t1 }, "validation", t1, rep.authorId);
    v(2, avant, "avant_modification", t2, DEMO_UIDS.secretaire);
    v(3, apres, "validation", t3, DEMO_UIDS.secretaire);
  }

  /* ---------------- Locataires (un par bon avec locataire) ---------------- */
  workOrders.forEach((wo) => {
    if (!wo.locataire) return;
    const rest = wo.adresse.rue.split(", ").slice(1).join(", ");
    const docs = [
      {
        type: "BT" as const,
        numero: wo.numeroBon,
        date: wo.dateEmission,
        objet: wo.objet,
        storagePath: wo.sourceFilePath ?? bonModelePath(wo),
        workOrderId: wo.id,
      },
    ];
    addContact(
      "Locataires",
      wo.locataire.nom,
      `${wo.residence} — ${rest || "logement"}`,
      `${wo.adresse.rue}, ${wo.adresse.codePostal} ${wo.adresse.ville}`,
      wo.adresse.ville,
      wo.locataire.telephone ? [tel(wo.locataire.telephone)] : [],
      {
        bailleur: wo.bailleur,
        residence: wo.residence,
        residenceContactId: resIds[wo.residence],
        docs,
      },
    );
  });

  /* ---------------- Fournisseurs ---------------- */
  const FOURN = [
    [
      "Quincaillerie du Port",
      "Serrurerie, clés, cylindres",
      "3 rue du Commerce, 06400 Cannes",
      "Cannes",
      "06 00 00 51 01",
    ],
    [
      "Menuiseries Pro Azur",
      "Pièces de menuiserie et volets roulants",
      "41 zone des Bréguières, 06600 Antibes",
      "Antibes",
      "06 00 00 51 02",
    ],
    [
      "Vitrerie de la Siagne",
      "Vitrages sur mesure",
      "7 chemin du Moulin, 06210 Mandelieu-la-Napoule",
      "Mandelieu-la-Napoule",
      "06 00 00 51 03",
    ],
    [
      "Brico Côte",
      "Bricolage, visserie, consommables",
      "120 route de Grasse, 06600 Antibes",
      "Antibes",
      "06 00 00 51 04",
    ],
    [
      "Moteurs & Volets 06",
      "Moteurs et télécommandes de volets",
      "8 avenue de l’Industrie, 06800 Cagnes-sur-Mer",
      "Cagnes-sur-Mer",
      "06 00 00 51 05",
    ],
    [
      "Outils Express",
      "Outillage électroportatif",
      "2 rue des Artisans, 06110 Le Cannet",
      "Le Cannet",
      "06 00 00 51 06",
    ],
  ] as const;
  const fournIds: Record<string, string> = {};
  // Fournisseur par défaut / conseillé selon le type de matériel commandé
  const POUR: Record<string, Record<string, "defaut" | "propose">> = {
    "Quincaillerie du Port": { serrure: "defaut", cylindre: "defaut" },
    "Brico Côte": { serrure: "propose", cylindre: "propose" },
    "Menuiseries Pro Azur": {
      "tablier-vr": "defaut",
      "axe-vr": "defaut",
      fenetre: "defaut",
      "porte-garage": "defaut",
    },
    "Moteurs & Volets 06": {
      "moteur-vr": "defaut",
      "tablier-vr": "propose",
      "axe-vr": "propose",
    },
    "Vitrerie de la Siagne": { vitrage: "defaut" },
  };
  FOURN.forEach(([nom, sub, adresse, ville, t], k) => {
    addContact("Fournisseurs", nom, sub, adresse, ville, [tel(t)], {
      mail: `commandes${k + 1}@fournisseur.example`,
      ...(POUR[nom] ? { commande: POUR[nom] } : {}),
    });
    fournIds[nom] = contacts[contacts.length - 1].id;
  });
  const fourn = (nom: (typeof FOURN)[number][0]) => {
    const f = FOURN.find((x) => x[0] === nom)!;
    return { contactId: fournIds[nom], nom, adresse: f[2], telephone: f[4] };
  };

  /* ---------------- Factures (environ 90 sur 4 mois) ---------------- */
  const FACT: [string, ExpenseCategory, number, number][] = [
    ["Quincaillerie du Port", "materiel", 12, 180],
    ["Brico Côte", "materiel", 8, 120],
    ["Menuiseries Pro Azur", "materiel", 40, 420],
    ["Moteurs & Volets 06", "materiel", 90, 360],
    ["Vitrerie de la Siagne", "materiel", 60, 280],
    ["Station Azur Énergies", "carburant", 45, 95],
    ["Station du Littoral", "carburant", 40, 90],
    ["Autoroute A8 — péage", "peage_parking", 3, 15],
    ["Parking des Arts", "peage_parking", 4, 12],
    ["Le Petit Comptoir", "repas", 11, 18],
    ["Outils Express", "outillage", 25, 260],
  ];
  const expenses: Expense[] = [];
  for (let i = 0; i < 90; i++) {
    const [fournisseur, categorie, min, max] = r.pick(FACT);
    const uid = r.chance(0.8) ? r.pick(TECHS) : r.pick(BUREAU);
    const j = Math.floor(Math.pow(r.next(), 1.4) * 120);
    const montantTTC = Math.round((min + r.next() * (max - min)) * 100) / 100;
    const avance =
      TECHS.includes(uid as (typeof TECHS)[number]) && r.chance(0.35);
    let status: ExpenseStatus = avance
      ? j > 20
        ? "rembourse"
        : r.chance(0.3)
          ? "rembourse"
          : "a_traiter"
      : j > 10
        ? "valide"
        : r.pick(["a_traiter", "valide"] as const);
    if (categorie === "repas" && r.chance(0.3)) status = "refuse";
    const taux = categorie === "repas" ? 10 : 20;
    const at = addDays(today, -j).getTime() + r.int(8, 19) * 3_600_000;
    const wo =
      categorie === "materiel" && r.chance(0.6)
        ? r.pick(workOrders.filter((w) => w.status !== "annule"))
        : null;
    const e: Expense = {
      id: `exp-${String(i + 1).padStart(3, "0")}`,
      authorId: uid,
      authorName: userName(uid),
      date: dayIso(-j),
      fournisseur,
      categorie,
      montantTTC,
      tauxTVA: taux,
      montantTVA:
        Math.round((montantTTC - montantTTC / (1 + taux / 100)) * 100) / 100,
      paymentMethod: (avance
        ? "avance_ouvrier"
        : "carte_societe") as PaymentMethod,
      workOrderId: wo?.id ?? null,
      photoPaths: [],
      status,
      createdAt: at,
      updatedAt: at,
    };
    if (avance) e.montantDu = montantTTC;
    if (wo) e.numeroBon = wo.numeroBon;
    if (status === "rembourse") {
      e.rembourseLe = dayIso(-Math.max(0, j - r.int(1, 6)));
      e.rembourseParId = r.pick([DEMO_UIDS.secretaire, DEMO_UIDS.secretaire2]);
    }
    if (status === "refuse")
      e.notes = "Repas non pris en charge (chantier à moins de 10 km).";
    expenses.push(e);
  }
  // Bons de livraison (matériel récupéré, sans prix) : valeurs fixes, sans tirage au hasard
  // (le reste de la démo garde les mêmes données)
  (
    [
      ["Point P — Nice Ouest", TECHS[0], 1, "Ciment, sable, 2 sacs de colle"],
      ["Menuiseries Pro Azur", TECHS[1], 3, "Tablier PVC blanc 770 × 2300"],
      ["Quincaillerie Riviera", TECHS[0], 6, "Cylindres européens 30 × 30 (3)"],
    ] as const
  ).forEach(([fournisseur, uid, j, notes], k) => {
    const at = addDays(today, -j).getTime() + 10 * 3_600_000;
    expenses.push({
      id: `bl-${k + 1}`,
      nature: "bon_livraison",
      authorId: uid,
      authorName: userName(uid),
      date: dayIso(-j),
      fournisseur,
      categorie: "materiel",
      montantTTC: 0,
      paymentMethod: "carte_societe",
      notes,
      photoPaths: [],
      status: j > 2 ? "valide" : "a_traiter",
      createdAt: at,
      updatedAt: at,
    });
  });

  // Événements sans bon : réunion du lundi, livraisons, rendez-vous divers (inventés)
  const evenements: Evenement[] = [];
  const jour = (offset: number, h: number, m = 0) => {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    d.setDate(d.getDate() + offset);
    return d.getTime();
  };
  const ev = (
    offset: number,
    h: number,
    m: number,
    dureeH: number,
    titre: string,
    assignedTo: string[],
    extra: Partial<Evenement> = {},
  ) => {
    const start = jour(offset, h, m);
    const d = new Date(start).getDay();
    if (d === 0 || d === 6) return;
    evenements.push({
      id: `ev-${evenements.length + 1}`,
      titre,
      assignedTo,
      rdv: { start, end: start + dureeH * 3_600_000 },
      createdBy: DEMO_UIDS.secretaire,
      createdAt: now,
      updatedAt: now,
      ...extra,
    });
  };
  for (let k = -21; k <= 28; k++) {
    if (new Date(jour(k, 12)).getDay() === 1)
      ev(k, 7, 30, 0.5, "Réunion d'équipe", [], {
        lieu: "Atelier",
        notes: "Point sur les bons en retard et le planning de la semaine.",
      });
    if (new Date(jour(k, 12)).getDay() === 3)
      ev(k, 7, 0, 0.75, "Retrait commande quincaillerie", [r.pick(TECHS)], {
        lieu: "Fournisseur, zone industrielle",
        notes: "Cylindres, paumelles, ferme-portes.",
      });
  }
  ev(
    1,
    16,
    30,
    1,
    "Visite résidence avec le gestionnaire",
    [TECHS[0], DEMO_UIDS.admin],
    {
      lieu: "Les Restanques, Nice",
      notes: "Repérage des portes de hall à remplacer.",
    },
  );
  ev(2, 12, 0, 1.5, "Contrôle technique camion", [TECHS[1]], {
    lieu: "Garage",
  });
  ev(4, 17, 0, 1, "Rendez-vous comptable", [DEMO_UIDS.admin]);
  ev(8, 8, 0, 3, "Formation travail en hauteur", [...TECHS], {
    lieu: "Centre de formation",
  });

  // Commandes de matériel (inventées)
  const jourMs = 86_400_000;
  // Chaque commande est rattachée à un rendez-vous de bon du technicien demandeur
  const rdvDe = (tech: string, k: number) => {
    const bons = workOrders
      .filter(
        (w) => w.rdv && w.assignedTo.includes(tech) && w.status !== "annule",
      )
      .sort(
        (x, y) =>
          Math.abs((x.rdv?.start ?? 0) - now) -
          Math.abs((y.rdv?.start ?? 0) - now),
      );
    const w = bons[k % Math.max(1, bons.length)];
    if (!w) return {};
    const { equipe, ...planning } = lienBon(w);
    return {
      planning,
      equipe,
      reference: planning.reference,
      workOrderId: w.id,
      pour: [libelleBon(w.numeroBon), w.residence].filter(Boolean).join(" · "),
    };
  };
  const commandes: Commande[] = [
    {
      id: "cmd-1",
      modele: "tablier-vr",
      materiel: "Tablier de volet roulant",
      details: {
        largeur: "770",
        hauteur: "2300",
        coloris: "Blanc",
        materiau: "PVC",
        lame: "Petite lame",
      },
      quantite: 1,
      urgent: true,
      fournisseur: fourn("Menuiseries Pro Azur"),
      ...rdvDe(TECHS[0], 0),
      statut: "a_commander",
      demandePar: TECHS[0],
      createdAt: now - 1 * jourMs,
      updatedAt: now - 1 * jourMs,
    },
    {
      id: "cmd-2",
      modele: "moteur-vr",
      materiel: "Moteur de volet roulant (Somfy)",
      details: {
        commande: "Radio",
        telecommande: "Murale",
        support: "Avec support",
        bague: "Octo 60",
      },
      quantite: 1,
      urgent: false,
      fournisseur: fourn("Moteurs & Volets 06"),
      ...rdvDe(TECHS[1], 0),
      statut: "a_commander",
      demandePar: TECHS[1],
      createdAt: now - 2 * jourMs,
      updatedAt: now - 2 * jourMs,
    },
    {
      id: "cmd-3",
      modele: "porte-garage",
      materiel: "Porte de garage basculante",
      details: {
        cotes: "Cotes de l'existant",
        largeur: "2400",
        hauteur: "2000",
        coloris: "Blanc",
      },
      quantite: 1,
      urgent: false,
      ...rdvDe(TECHS[0], 1),
      statut: "a_commander",
      demandePar: TECHS[0],
      createdAt: now - 3 * jourMs,
      updatedAt: now - 3 * jourMs,
    },
    {
      id: "cmd-4",
      modele: "cylindre",
      materiel: "Cylindre / verrou",
      details: {
        type: "Cylindre",
        bouton: "Sans bouton",
        cotes: "30 × 40",
        profil: "MV2",
        cles: "5",
      },
      quantite: 4,
      urgent: false,
      fournisseur: fourn("Quincaillerie du Port"),
      ...rdvDe(TECHS[1], 1),
      statut: "commandee",
      demandePar: TECHS[1],
      commandeeLe: now - 2 * jourMs,
      commandeePar: DEMO_UIDS.admin,
      createdAt: now - 5 * jourMs,
      updatedAt: now - 2 * jourMs,
    },
    {
      id: "cmd-5",
      modele: "vitrage",
      materiel: "Vitrage",
      details: {
        largeur: "640",
        hauteur: "1180",
        composition: "4/16/4 feuilleté",
      },
      quantite: 2,
      urgent: true,
      fournisseur: fourn("Vitrerie de la Siagne"),
      ...rdvDe(TECHS[0], 2),
      statut: "a_recuperer",
      demandePar: TECHS[0],
      commandeeLe: now - 6 * jourMs,
      commandeePar: DEMO_UIDS.secretaire,
      preteLe: now - jourMs,
      createdAt: now - 8 * jourMs,
      updatedAt: now - jourMs,
    },
    {
      id: "cmd-6",
      modele: "fenetre",
      materiel: "Fenêtre",
      details: {
        type: "Fenêtre",
        materiau: "PVC",
        cotes: "Cotes hors tout",
        largeur: "1200",
        hauteur: "1350",
        vantaux: "2 vantaux",
        principal: "Droite",
        fixes: "Aucune",
        coloris: "Blanc",
      },
      quantite: 1,
      urgent: false,
      fournisseur: fourn("Menuiseries Pro Azur"),
      ...rdvDe(TECHS[1], 2),
      statut: "recuperee",
      demandePar: TECHS[1],
      commandeeLe: now - 12 * jourMs,
      commandeePar: DEMO_UIDS.admin,
      preteLe: now - 9 * jourMs,
      recuperateur: TECHS[1],
      recupereeLe: now - 8 * jourMs,
      recupereePar: TECHS[1],
      livree: false,
      rangement: "personne",
      detenteur: TECHS[1],
      createdAt: now - 14 * jourMs,
      updatedAt: now - 8 * jourMs,
    },
    {
      id: "cmd-7",
      modele: "cylindre",
      materiel: "Cylindre / verrou",
      details: {
        type: "Cylindre",
        bouton: "À bouton",
        cotes: "35 × 35",
        profil: "Bâtard",
        cles: "3",
      },
      quantite: 1,
      urgent: false,
      fournisseur: fourn("Quincaillerie du Port"),
      dispo: "fournisseur",
      ...rdvDe(TECHS[0], 3),
      statut: "a_recuperer",
      demandePar: TECHS[0],
      preteLe: now - jourMs,
      createdAt: now - jourMs,
      updatedAt: now - jourMs,
    },
    {
      id: "cmd-8",
      modele: "moteur-vr",
      materiel: "Moteur de volet roulant (Somfy)",
      details: { commande: "Filaire", support: "Sans support", bague: "ZF64" },
      quantite: 1,
      urgent: false,
      dispo: "personne",
      rangement: "personne",
      detenteur: TECHS[1],
      ...rdvDe(TECHS[1], 3),
      statut: "recuperee",
      demandePar: TECHS[1],
      recupereeLe: now - 2 * jourMs,
      createdAt: now - 2 * jourMs,
      updatedAt: now - 2 * jourMs,
    },
    {
      id: "cmd-9",
      modele: "vitrage",
      materiel: "Vitrage",
      details: { largeur: "480", hauteur: "960", composition: "4/16/4" },
      quantite: 1,
      urgent: false,
      fournisseur: fourn("Vitrerie de la Siagne"),
      ...rdvDe(TECHS[0], 4),
      statut: "recuperee",
      demandePar: TECHS[0],
      commandeeLe: now - 7 * jourMs,
      commandeePar: DEMO_UIDS.secretaire,
      preteLe: now - 3 * jourMs,
      recupereeLe: now - 2 * jourMs,
      recupereePar: DEMO_UIDS.secretaire,
      livree: true,
      rangement: "bureau",
      createdAt: now - 9 * jourMs,
      updatedAt: now - 2 * jourMs,
    },
  ];

  // Romain en congés la semaine prochaine, remplacé par Ludwig
  const isoDans = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const absences: Absence[] = [
    {
      id: "abs-1",
      uid: DEMO_UIDS.ouvrier2,
      motif: "conges",
      du: isoDans(7),
      au: isoDans(11),
      remplacant: DEMO_UIDS.ouvrier1,
      createdBy: DEMO_UIDS.ouvrier2,
      createdAt: now - 3 * jourMs,
      updatedAt: now - 3 * jourMs,
    },
  ];

  // Ses rendez-vous de la période sont déjà passés à son remplaçant
  for (const a of absences) {
    const [debut, fin] = plageAbsence(a);
    for (const x of [...workOrders, ...evenements])
      if (x.rdv && x.rdv.start >= debut && x.rdv.start < fin)
        x.assignedTo = remplacerAssignes(x.assignedTo, a.uid, a.remplacant);
  }

  // Heures : les 3 semaines passées signées (2 validées), la semaine en cours commencée
  const SIGNATURE_DEMO = `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60"><path d="M10 40 C 30 5, 50 55, 70 25 S 110 50, 130 20 S 170 45, 190 15" fill="none" stroke="#1a2a6c" stroke-width="3"/></svg>',
  )}`;
  const lundiCourant = lundiDe(isoDans(0));
  const heures: SemaineHeures[] = [];
  for (const uid of [DEMO_UIDS.ouvrier1, DEMO_UIDS.ouvrier2])
    for (let i = 3; i >= 0; i--) {
      const lundi = ajouterJours(lundiCourant, -7 * i);
      const jours: SemaineHeures["jours"] = {};
      for (const iso of joursDeLaSemaine(lundi).slice(0, 5)) {
        if (i === 0 && iso >= isoDans(0)) break;
        jours[iso] = { plages: journeeNormale(iso) };
      }
      // Heures en plus : une fin de journée tardive, une journée sans pause
      const mardi = ajouterJours(lundi, 1);
      if (jours[mardi] && uid === DEMO_UIDS.ouvrier1)
        jours[mardi] = {
          plages: [
            { debut: "07:30", fin: "12:00" },
            { debut: "12:30", fin: "19:45" },
          ],
        };
      const mercredi = ajouterJours(lundi, 2);
      if (jours[mercredi] && i === 2)
        jours[mercredi] = { plages: [{ debut: "07:00", fin: "16:00" }] };
      const signee = i > 0;
      heures.push({
        id: idSemaine(uid, lundi),
        uid,
        lundi,
        jours,
        statut: !signee ? "brouillon" : i > 1 ? "validee" : "signee",
        signature: signee ? SIGNATURE_DEMO : null,
        signeLe: signee ? now - (7 * i - 4) * jourMs : null,
        validePar: i > 1 ? DEMO_UIDS.secretaire : null,
        valideLe: i > 1 ? now - (7 * i - 5) * jourMs : null,
        createdAt: now - 7 * i * jourMs,
        updatedAt: now - (7 * i - 4) * jourMs,
      });
    }

  const byId = <T>(list: T[], key: (x: T) => string) =>
    Object.fromEntries(list.map((x) => [key(x), x]));
  return {
    version: 1,
    seededAt: now,
    users: byId(users, (u) => u.uid),
    workOrders: byId(workOrders, (w) => w.id),
    reports: byId(reports, (x) => x.id),
    reportVersions: byId(reportVersions, (v) => v.id),
    contacts: byId(contacts, (c) => c.id),
    expenses: byId(expenses, (e) => e.id),
    evenements: byId(evenements, (e) => e.id),
    absences: byId(absences, (a) => a.id),
    heures: byId(heures, (h) => h.id),
    commandes: byId(commandes, (c) => c.id),
    bailleurs: byId(bailleurs, (b) => b.id),
    files: {},
    sessionUid: null,
  };
}
