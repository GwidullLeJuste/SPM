/**
 * Enseignes courantes (fournisseurs du bâtiment, carburant, péages / parkings, restauration,
 * grande distribution) et leur catégorie de frais par défaut.
 */
import type { ExpenseCategory } from "@/types/models";

export interface SupplierRowView {
  /** texte « clé » de la ligne (majuscules sans accents, OCR corrigé) */
  key: string;
  /** la ligne contient-elle un montant ? */
  hasAmount: boolean;
}

export interface SupplierDef {
  /** nom affiché */
  name: string;
  /**
   * Variantes (en majuscules, sans accents). Une variante de 7 lettres ou plus est cherchée de
   * façon approchée (fautes d'OCR tolérées) ; une plus courte doit apparaître comme mot entier.
   */
  aliases: string[];
  category?: ExpenseCategory;
  /** variantes courtes et ambiguës, acceptées seulement dans l'en-tête du ticket */
  headerOnly?: string[];
  /** filtre supplémentaire pour les variantes `headerOnly` */
  headerGuard?: (row: SupplierRowView) => boolean;
}

export const SUPPLIERS: SupplierDef[] = [
  // --- Bâtiment / bricolage / négoce ---
  { name: "Leroy Merlin", aliases: ["LEROY MERLIN"], category: "materiel" },
  { name: "Castorama", aliases: ["CASTORAMA"], category: "materiel" },
  { name: "Brico Dépôt", aliases: ["BRICO DEPOT"], category: "materiel" },
  { name: "Bricomarché", aliases: ["BRICOMARCHE"], category: "materiel" },
  { name: "Bricoman", aliases: ["BRICOMAN"], category: "materiel" },
  {
    name: "Mr.Bricolage",
    aliases: ["MR BRICOLAGE", "MONSIEUR BRICOLAGE"],
    category: "materiel",
  },
  { name: "Weldom", aliases: ["WELDOM"], category: "materiel" },
  { name: "Point P", aliases: ["POINT P", "POINT.P"], category: "materiel" },
  { name: "Cedeo", aliases: ["CEDEO"], category: "materiel" },
  { name: "Rexel", aliases: ["REXEL"], category: "materiel" },
  { name: "Würth", aliases: ["WURTH", "WUERTH"], category: "materiel" },
  { name: "Prolians", aliases: ["PROLIANS"], category: "materiel" },
  { name: "Gedimat", aliases: ["GEDIMAT"], category: "materiel" },
  { name: "Big Mat", aliases: ["BIG MAT", "BIGMAT"], category: "materiel" },
  { name: "Foussier", aliases: ["FOUSSIER"], category: "materiel" },
  { name: "Tout Faire", aliases: ["TOUT FAIRE"], category: "materiel" },
  {
    name: "La Plateforme du Bâtiment",
    aliases: ["PLATEFORME DU BATIMENT"],
    category: "materiel",
  },
  { name: "CGED", aliases: ["CGED"], category: "materiel" },
  { name: "Sonepar", aliases: ["SONEPAR"], category: "materiel" },
  { name: "Yesss Électrique", aliases: ["YESSS"], category: "materiel" },
  { name: "Richardson", aliases: ["RICHARDSON"], category: "materiel" },
  { name: "Dispano", aliases: ["DISPANO"], category: "materiel" },
  // --- Location de matériel ---
  { name: "Kiloutou", aliases: ["KILOUTOU"], category: "outillage" },
  { name: "Loxam", aliases: ["LOXAM"], category: "outillage" },
  // --- Carburant ---
  {
    name: "TotalEnergies",
    aliases: [
      "TOTALENERGIES",
      "TOTAL ENERGIES",
      "TOTAL ACCESS",
      "RELAIS TOTAL",
      "STATION TOTAL",
    ],
    category: "carburant",
    headerOnly: ["TOTAL"],
    headerGuard: (r) =>
      !r.hasAmount &&
      !/TOTAL\s*(T\.?T\.?C|H\.?T|EUR|A\s*PAYER|T\.?V\.?A|GENERAL|NET|DU\b)/.test(
        r.key,
      ),
  },
  { name: "Esso", aliases: ["ESSO", "ESSO EXPRESS"], category: "carburant" },
  {
    name: "BP",
    aliases: [],
    category: "carburant",
    headerOnly: ["BP"],
    // « BP 123 » = boîte postale
    headerGuard: (r) => !/\bBP\s*\d/.test(r.key) && !r.hasAmount,
  },
  { name: "Shell", aliases: ["SHELL"], category: "carburant" },
  { name: "Avia", aliases: ["AVIA"], category: "carburant" },
  { name: "Dyneff", aliases: ["DYNEFF"], category: "carburant" },
  { name: "Agip", aliases: ["AGIP"], category: "carburant" },
  // --- Péages / parkings ---
  {
    name: "Vinci Autoroutes",
    aliases: ["VINCI AUTOROUTES", "VINCI"],
    category: "peage_parking",
  },
  { name: "Escota", aliases: ["ESCOTA"], category: "peage_parking" },
  { name: "APRR", aliases: ["APRR"], category: "peage_parking" },
  { name: "Sanef", aliases: ["SANEF"], category: "peage_parking" },
  {
    name: "ASF",
    aliases: ["ASF", "AUTOROUTES DU SUD"],
    category: "peage_parking",
  },
  { name: "Cofiroute", aliases: ["COFIROUTE"], category: "peage_parking" },
  {
    name: "Indigo",
    aliases: [],
    headerOnly: ["INDIGO"],
    category: "peage_parking",
  },
  { name: "Effia", aliases: ["EFFIA"], category: "peage_parking" },
  { name: "Saemes", aliases: ["SAEMES"], category: "peage_parking" },
  {
    name: "Q-Park",
    aliases: ["Q PARK", "Q-PARK", "QPARK"],
    category: "peage_parking",
  },
  // --- Restauration ---
  { name: "McDonald's", aliases: ["MCDONALD", "MC DONALD"], category: "repas" },
  { name: "Brioche Dorée", aliases: ["BRIOCHE DOREE"], category: "repas" },
  { name: "Burger King", aliases: ["BURGER KING"], category: "repas" },
  { name: "KFC", aliases: [], headerOnly: ["KFC"], category: "repas" },
  { name: "Subway", aliases: ["SUBWAY"], category: "repas" },
  // --- Grande distribution (catégorie selon les articles) ---
  { name: "Intermarché", aliases: ["INTERMARCHE"] },
  { name: "Carrefour", aliases: ["CARREFOUR"] },
  { name: "E.Leclerc", aliases: ["LECLERC"] },
  { name: "Auchan", aliases: ["AUCHAN"] },
  { name: "Lidl", aliases: ["LIDL"] },
  { name: "Aldi", aliases: [], headerOnly: ["ALDI"] },
  {
    name: "Super U",
    aliases: ["SUPER U", "HYPER U", "MARCHE U", "U EXPRESS", "SYSTEME U"],
  },
  { name: "Monoprix", aliases: ["MONOPRIX"] },
  { name: "Franprix", aliases: ["FRANPRIX"] },
  { name: "Casino", aliases: ["CASINO", "GEANT CASINO"] },
];
