import { accesDuBon, resumeAcces } from "./acces";
import type { Contact } from "@/types/models";

const fiche = (p: Partial<Contact>): Contact =>
  ({
    id: p.nom,
    cat: "Résidences",
    nom: "X",
    sub: "",
    adresse: "",
    ville: "Nice",
    tels: [],
    codes: [],
    docs: [],
    searchText: "",
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as Contact;

const bon = {
  residence: "Les Oliviers",
  bailleur: "Erilia",
  adresse: { rue: "1 rue A", codePostal: "06000", ville: "Nice" },
  locataire: { nom: "Mme Test Alice" },
};

describe("accesDuBon", () => {
  it("réunit les codes de la résidence et du logement, sans doublon, et les notes", () => {
    const contacts = [
      fiche({
        nom: "Les Oliviers",
        bailleur: "Erilia",
        codes: [
          { label: "Portail", code: "1234" },
          { label: "", code: "9999" },
        ],
        noteAcces: "Clé chez le gardien",
      }),
      fiche({
        nom: "Mme Test Alice",
        cat: "Locataires",
        residence: "Les Oliviers",
        codes: [
          { label: "Porte", code: "5678" },
          { label: "Portail", code: "1234" },
        ],
      }),
      fiche({ nom: "Autre", codes: [{ label: "X", code: "0000" }] }),
    ];
    const a = accesDuBon(bon, contacts);
    expect(a.codes).toEqual([
      { label: "Portail", code: "1234", ou: "Résidence" },
      { label: "Code", code: "9999", ou: "Résidence" },
      { label: "Porte", code: "5678", ou: "Logement" },
    ]);
    expect(a.notes).toEqual(["Clé chez le gardien"]);
    expect(resumeAcces(a)).toBe("Portail 1234 · Code 9999 · Porte 5678");
  });

  it("ne renvoie rien sans fiche", () => {
    expect(accesDuBon(bon, [])).toEqual({ codes: [], notes: [] });
  });
});
