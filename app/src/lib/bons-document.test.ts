import { bonsPourDocument } from "@/lib/bons-document";
import type { WorkOrder } from "@/types/models";

const w = (id: string, p: Partial<WorkOrder>): WorkOrder =>
  ({
    id,
    numeroBon: id,
    bailleur: "Bailleur Test",
    residence: "Les Essais",
    adresse: { rue: "1 rue Test", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "Mme Test" },
    objet: "Serrure",
    status: "a_planifier",
    assignedTo: [],
    rdv: null,
    createdAt: 1,
    ...p,
  }) as WorkOrder;

const doc = { locataire: { nom: "Mme Test" }, residence: "Les Essais" };
const bons = [
  w("A", { createdAt: 1 }),
  w("B", { createdAt: 5 }),
  w("C", { locataire: null, lieuType: "parties_communes", createdAt: 9 }),
  w("D", {
    residence: "Ailleurs",
    locataire: { nom: "M. Autre" },
    objet: "Volet",
  }),
];

describe("bons à associer à un document", () => {
  it("même locataire d'abord, puis même résidence ; pas les autres sans recherche", () => {
    expect(bonsPourDocument(doc, bons, "").map((x) => x.w.id)).toEqual([
      "B",
      "A",
      "C",
    ]);
    expect(bonsPourDocument(doc, bons, "")[0].proche).toBe("locataire");
  });
  it("la recherche trouve aussi les autres bons", () => {
    expect(bonsPourDocument(doc, bons, "volet").map((x) => x.w.id)).toEqual([
      "D",
    ]);
  });
});
