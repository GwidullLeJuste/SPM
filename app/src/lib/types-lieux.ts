/**
 * Attestation : type de l'élément (volet, fenêtre…) et lieux de l'intervention (séjour, cuisine…).
 * Plusieurs choix possibles pour chacun (demande de Ludwig 30/12) ; un choix tapé à la main est
 * gardé tel quel. Pré-remplis à la création depuis l'objet du bon.
 */

/** Types proposés, dans l'ordre des interventions les plus courantes */
export const TYPES_ELEMENT = [
  "Volet roulant",
  "Volet battant",
  "Fenêtre",
  "Porte-fenêtre",
  "Porte d'entrée",
  "Porte intérieure",
  "Porte de placard",
  "Serrure",
  "Ferme-porte",
  "Boîte aux lettres",
  "Store",
  "Portail",
  "Porte de garage",
  "Garde-corps",
] as const;

/** Lieux proposés : logement puis parties communes */
export const LIEUX = [
  "Séjour",
  "Cuisine",
  "Chambre",
  "Salle de bain",
  "WC",
  "Entrée",
  "Couloir",
  "Balcon / terrasse",
  "Cave",
  "Garage",
  "Hall",
  "Cage d'escalier",
  "Local poubelles",
  "Parking",
  "Extérieur",
] as const;

/** Nombre de choix gardés au plus (même limite dans firestore.rules) */
export const MAX_CHOIX = 20;
/** Longueur d'un choix tapé à la main */
export const MAX_LONGUEUR = 60;

const simple = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, " ")
    .toLowerCase();

/** Même choix, accents et majuscules ignorés */
export const memeChoix = (a: string, b: string) =>
  simple(a.trim()) === simple(b.trim());

/** Ajoute ou retire un choix (bascule), sans doublon ni texte vide. */
export function basculer(liste: readonly string[], choix: string): string[] {
  const c = choix.trim().slice(0, MAX_LONGUEUR);
  if (!c) return [...liste];
  const deja = liste.some((x) => simple(x) === simple(c));
  if (deja) return liste.filter((x) => simple(x) !== simple(c));
  return liste.length >= MAX_CHOIX ? [...liste] : [...liste, c];
}

/** Choix proposés + ceux déjà gardés qui n'y sont pas (tapés à la main), à la fin. */
export function avecLesAutres(
  proposes: readonly string[],
  gardes: readonly string[],
): string[] {
  const connus = new Set(proposes.map(simple));
  return [...proposes, ...gardes.filter((g) => !connus.has(simple(g)))];
}

/** Mots de l'objet → type (le plus précis d'abord) */
const MOTS_TYPE: [RegExp, (typeof TYPES_ELEMENT)[number]][] = [
  [/\bvolets? roulants?\b|\btablier\b|\bsangle\b|\bcardan\b/, "Volet roulant"],
  [/\bvolets? battants?\b|\bpersiennes?\b/, "Volet battant"],
  [/\bporte[- ]fenetres?\b/, "Porte-fenêtre"],
  [/\bfenetres?\b|\bcremone\b|\bentree d air\b/, "Fenêtre"],
  [/\bporte (d )?entree\b|\bporte paliere\b/, "Porte d'entrée"],
  [/\bplacards?\b/, "Porte de placard"],
  [/\bporte de garage\b/, "Porte de garage"],
  [/\bferme[- ]portes?\b/, "Ferme-porte"],
  [/\bboites? aux lettres\b/, "Boîte aux lettres"],
  [/\bserrures?\b|\bcylindre\b|\bbarillet\b|\bverrou\b/, "Serrure"],
  [/\bstores?\b/, "Store"],
  [/\bportail\b/, "Portail"],
  [/\bgarde[- ]corps\b/, "Garde-corps"],
];

const MOTS_LIEU: [RegExp, (typeof LIEUX)[number]][] = [
  [/\bsejour\b|\bsalon\b/, "Séjour"],
  [/\bcuisine\b/, "Cuisine"],
  [/\bchambres?\b/, "Chambre"],
  [/\bsalle de bains?\b|\bsdb\b/, "Salle de bain"],
  [/\bwc\b|\btoilettes\b/, "WC"],
  [/\bcouloir\b/, "Couloir"],
  [/\bbalcon\b|\bterrasse\b|\bloggia\b/, "Balcon / terrasse"],
  [/\bcave\b/, "Cave"],
  [/\bhall\b/, "Hall"],
  [/\bescaliers?\b/, "Cage d'escalier"],
  [/\bpoubelles?\b/, "Local poubelles"],
  [/\bparking\b/, "Parking"],
];

/** Type(s) et lieu(x) devinés dans l'objet du bon (et l'endroit, en parties communes). */
export function devinerTypesLieux(
  ...textes: (string | null | undefined)[]
): { typesElement: string[]; lieux: string[] } {
  const t = simple(textes.filter(Boolean).join(" "));
  // Chaque mot trouvé est retiré : « porte-fenêtre » ne compte pas aussi comme « fenêtre »
  let reste = t;
  const typesElement: string[] = [];
  for (const [re, v] of MOTS_TYPE) {
    const g = new RegExp(re.source, "g");
    if (g.test(reste)) {
      typesElement.push(v);
      reste = reste.replace(g, " ");
    }
  }
  const lieux = MOTS_LIEU.filter(([re]) => re.test(t)).map(([, v]) => v);
  return { typesElement, lieux };
}

/**
 * Liste lue dans la base : seulement des textes non vides, coupés et sans doublon (une écriture
 * fabriquée à la main ne doit pas faire planter l'écran).
 */
export function listeSure(l: unknown): string[] {
  if (!Array.isArray(l)) return [];
  return l
    .filter((x): x is string => typeof x === "string")
    .reduce<string[]>((acc, x) => basculerSiAbsent(acc, x), [])
    .slice(0, MAX_CHOIX);
}
const basculerSiAbsent = (acc: string[], x: string) =>
  acc.some((a) => memeChoix(a, x)) ? acc : basculer(acc, x);

/** Texte court pour le PDF, la montre et les listes : « Volet roulant, Fenêtre ». */
export function texteChoix(liste: readonly string[] | null | undefined): string {
  return (liste ?? [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .join(", ");
}
