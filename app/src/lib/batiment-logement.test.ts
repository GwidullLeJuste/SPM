import { batLogtPour, lireBatLogt } from "@/lib/batiment-logement";
import type { Contact, Report } from "@/types/models";

const contact = (p: Partial<Contact>): Contact => ({
  id: "c1",
  cat: "Locataires",
  nom: "Test Exemple",
  sub: "",
  adresse: "",
  ville: "Nice",
  residence: "Les Essais",
  tels: [],
  codes: [],
  docs: [],
  searchText: "",
  createdAt: 1,
  updatedAt: 1,
  ...p,
});
const doc = (p: Partial<Report>): Report =>
  ({
    id: "r",
    type: "devis",
    locataire: { nom: "Test Exemple" },
    residence: "Les Essais",
    updatedAt: 1,
    ...p,
  }) as Report;
const src = {
  locataire: { nom: "Test Exemple" },
  residence: "Les Essais",
  adresse: { rue: "1 rue Exemple, Bât B, Apt 34", ville: "Nice" },
};

describe("bâtiment et logement", () => {
  it("lit l'adresse", () => {
    expect(lireBatLogt("1 rue X, Bât b, Esc 2, 3e étage, Appt 12")).toEqual({
      batiment: "Bâtiment B / Escalier 2 / 3e étage",
      logement: "Appartement n° 12",
    });
    expect(lireBatLogt("1 rue X")).toEqual({ batiment: "", logement: "" });
  });
  it("fiche du locataire d'abord", () => {
    const c = contact({ batiment: "Bâtiment A", logement: "Porte 7" });
    expect(batLogtPour(src, [c], [])).toEqual({
      batiment: "Bâtiment A",
      logement: "Porte 7",
    });
  });
  it("puis le dernier document du même locataire", () => {
    const docs = [
      doc({ batiment: "Ancien", updatedAt: 1 }),
      doc({ batiment: "Récent", logement: "Type 3", updatedAt: 5 }),
      doc({ locataire: { nom: "Autre" }, batiment: "Non", updatedAt: 9 }),
    ];
    expect(batLogtPour(src, [contact({})], docs)).toEqual({
      batiment: "Récent",
      logement: "Type 3",
    });
  });
  it("sinon l'adresse", () => {
    expect(batLogtPour(src, [], [])).toEqual({
      batiment: "Bâtiment B",
      logement: "Appartement n° 34",
    });
  });
});
