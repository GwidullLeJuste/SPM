import type { Contact } from "@/types/models";

import {
  annuairePlan,
  gestionnaireSuggestions,
  residenceHasGestionnaire,
  subAvecGestionnaire,
} from "./annuaireSync";

const c = (
  p: Partial<Contact> & Pick<Contact, "id" | "cat" | "nom">,
): Contact => ({
  sub: "",
  adresse: "",
  ville: "",
  tels: [],
  codes: [],
  docs: [],
  searchText: "",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const contacts: Contact[] = [
  c({
    id: "g1",
    cat: "Gestionnaires",
    nom: "Bruno Exemple",
    bailleur: "Erilia",
    tels: [{ label: "Portable", numero: "06 00 00 00 06" }],
  }),
  c({ id: "g2", cat: "Gestionnaires", nom: "Alice Test", bailleur: "Erilia" }),
  c({
    id: "g3",
    cat: "Gestionnaires",
    nom: "Autre Bailleur",
    bailleur: "CDC Habitat",
  }),
  c({
    id: "r1",
    cat: "Résidences",
    nom: "Les Pins Fictifs",
    bailleur: "Erilia",
    ville: "Nice",
    sub: "Erilia · Gest. Bruno Exemple",
  }),
  c({
    id: "r2",
    cat: "Résidences",
    nom: "Le Parc Test",
    bailleur: "Erilia",
    ville: "Nice",
    sub: "Erilia",
    gestionnaireContactId: "g2",
  }),
  c({
    id: "r3",
    cat: "Résidences",
    nom: "Les Cèdres Test",
    bailleur: "Erilia",
    ville: "Nice",
    sub: "Erilia · Gest. Bruno Exemple",
  }),
  c({
    id: "r4",
    cat: "Résidences",
    nom: "Le Vide Test",
    bailleur: "Erilia",
    ville: "Nice",
    sub: "Erilia Agence Nice",
  }),
];

const bon = (residence: string) => ({
  residence,
  bailleur: "Erilia",
  adresse: { rue: "1 rue Exemple", codePostal: "06000", ville: "Nice" },
  lieuType: "parties_communes" as const,
  locataire: null,
  objet: "Porte hall",
});

describe("mise à jour de l’annuaire", () => {
  it("gestionnaire connu ou non", () => {
    expect(residenceHasGestionnaire(contacts[3], contacts)).toBe(true);
    expect(residenceHasGestionnaire(contacts[4], contacts)).toBe(true);
    expect(residenceHasGestionnaire(contacts[6], contacts)).toBe(false);
  });

  it("suggestions : même bailleur, secteur en tête", () => {
    expect(
      gestionnaireSuggestions(bon("X"), contacts).map((s) => [
        s.contact.id,
        s.secteur,
      ]),
    ).toEqual([
      ["g1", 2],
      ["g2", 1],
    ]);
  });

  it("résidence absente : fiche créée depuis le bon", () => {
    const p = annuairePlan(bon("Résidence Nouvelle Test"), contacts);
    expect(p.create).toMatchObject({
      cat: "Résidences",
      nom: "Résidence Nouvelle Test",
      bailleur: "Erilia",
      ville: "Nice",
      adresse: "1 rue Exemple, 06000 Nice",
      sub: "Erilia",
    });
    expect(p.create?.searchText).toContain("nouvelle test");
    expect(
      annuairePlan(bon("Résidence Nouvelle Test"), contacts, contacts[0])
        .create,
    ).toMatchObject({
      sub: "Erilia · Gest. Bruno Exemple",
      gestionnaireContactId: "g1",
    });
    expect(annuairePlan(bon(""), contacts)).toEqual({});
  });

  it("gestionnaire trouvé par son nom : résidence reliée à sa fiche", () => {
    expect(annuairePlan(bon("Les Pins Fictifs"), contacts)).toEqual({
      update: { id: "r1", patch: { gestionnaireContactId: "g1" } },
    });
    expect(annuairePlan(bon("Le Parc Test"), contacts)).toEqual({});
    expect(annuairePlan(bon("Le Vide Test"), contacts)).toEqual({});
  });

  it("gestionnaire choisi : enregistré dans la résidence", () => {
    expect(
      annuairePlan(bon("Le Vide Test"), contacts, contacts[1]).update,
    ).toMatchObject({
      id: "r4",
      patch: {
        sub: "Erilia Agence Nice · Gest. Alice Test",
        gestionnaireContactId: "g2",
      },
    });
    expect(
      subAvecGestionnaire("Erilia · Gest. Ancien Nom · Bât A", "Nouveau"),
    ).toBe("Erilia · Bât A · Gest. Nouveau");
  });
});
