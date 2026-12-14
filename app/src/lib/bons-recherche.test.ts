import { filtrerBons } from "./bons-recherche";
import type { WorkOrder } from "@/types/models";

const wo = (id: string, extra: Partial<WorkOrder>): WorkOrder => ({
  id,
  numeroBon: "",
  bailleur: "Bailleur Test",
  residence: "",
  adresse: { rue: "", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: null,
  objet: "",
  dateEmission: "2026-12-01",
  delaiJours: null,
  dateEcheance: null,
  status: "a_planifier",
  assignedTo: [],
  rdv: null,
  createdBy: "u",
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});

const bons = [
  wo("a", {
    numeroBon: "DT2026-000111",
    residence: "Les Églantiers",
    locataire: { nom: "Martin Paul", telephone: "0600000001" },
    objet: "Volet bloqué",
  }),
  wo("b", {
    numeroBon: "F01/2222",
    residence: "Le Parc",
    objet: "Serrure",
    status: "termine",
  }),
];

it("cherche sans accents ni majuscules, sur plusieurs mots", () => {
  expect(filtrerBons(bons, "eglantiers volet").map((w) => w.id)).toEqual(["a"]);
  expect(filtrerBons(bons, "2222").map((w) => w.id)).toEqual(["b"]);
  expect(filtrerBons(bons, "terminé").map((w) => w.id)).toEqual(["b"]);
  expect(filtrerBons(bons, "").length).toBe(2);
});

it("retrouve un numéro de téléphone tapé avec des espaces", () => {
  expect(filtrerBons(bons, "06 00 00 00 01").map((w) => w.id)).toEqual(["a"]);
});

test("cherche aussi dans le texte ajouté par l'écran (gestionnaire)", () => {
  const gest = (w: WorkOrder) => (w.id === "b" ? "Nicolas Girard" : undefined);
  expect(filtrerBons(bons, "girard", gest).map((w) => w.id)).toEqual(["b"]);
  expect(filtrerBons(bons, "girard").length).toBe(0);
});
