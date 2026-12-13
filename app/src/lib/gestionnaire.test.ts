import type { Contact } from "@/types/models";

import {
  findGestionnaire,
  findResidence,
  gestionnaireNames,
  needsGestionnaire,
  residenceKey,
} from "./gestionnaire";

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
    id: "r1",
    cat: "Résidences",
    nom: "Les Oliviers Fictifs",
    bailleur: "Erilia",
    ville: "Nice",
    sub: "Erilia Agence Nice · Programme 1 · Gest. Alice Ancienne / Bruno Exemple · Gest. Bruno Exemple",
    tels: [
      { label: "Agence Nice", numero: "04 00 00 00 01" },
      { label: "Bruno", numero: "06 00 00 00 02" },
    ],
  }),
  c({
    id: "r2",
    cat: "Résidences",
    nom: "Le Clos Imaginaire",
    bailleur: "Erilia",
    ville: "Cannes",
    sub: "Erilia Agence Cannes · Émetteur Chloé Test (04 00 00 00 03)",
    tels: [{ label: "Chloé", numero: "06 00 00 00 04" }],
  }),
  c({
    id: "r3",
    cat: "Résidences",
    nom: "Les Oliviers Fictifs",
    bailleur: "CDC Habitat",
    ville: "Antibes",
    sub: "Gest. Autre Personne",
  }),
  c({
    id: "g1",
    cat: "Gestionnaires",
    nom: "Bruno Exemple",
    bailleur: "Erilia",
    mail: "bruno@example.invalid",
    tels: [
      { label: "Fixe", numero: "04 00 00 00 05" },
      { label: "Portable", numero: "06 00 00 00 06" },
    ],
  }),
];

const bon = {
  residence: "Résidence Les Oliviers Fictifs",
  bailleur: "Erilia",
  adresse: { rue: "1 rue X", ville: "Nice" },
  lieuType: "parties_communes" as const,
  locataire: null,
  objet: "Porte hall",
};

describe("gestionnaire", () => {
  it("quand chercher", () => {
    expect(
      needsGestionnaire({
        lieuType: "parties_communes",
        locataire: null,
        objet: "",
      }),
    ).toBe(true);
    expect(
      needsGestionnaire({
        lieuType: "logement_occupe",
        locataire: null,
        objet: "",
      }),
    ).toBe(true);
    expect(
      needsGestionnaire({
        lieuType: "logement_occupe",
        locataire: { nom: "M. X" },
        objet: "État des lieux de sortie",
      }),
    ).toBe(true);
    expect(
      needsGestionnaire({
        lieuType: "logement_occupe",
        locataire: { nom: "M. X" },
        objet: "Serrure",
      }),
    ).toBe(false);
  });

  it("nom de résidence", () => {
    expect(residenceKey("Résidence Les Oliviers Fictifs")).toBe(
      "oliviers fictifs",
    );
    expect(findResidence(bon, contacts)?.id).toBe("r1");
    expect(
      findResidence({ ...bon, bailleur: "CDC Habitat" }, contacts)?.id,
    ).toBe("r3");
  });

  it("dernier gestionnaire cité, sinon émetteur", () => {
    expect(gestionnaireNames(contacts[0].sub)).toEqual({
      nom: "Bruno Exemple",
      role: "Gestionnaire",
    });
    expect(gestionnaireNames(contacts[1].sub)).toEqual({
      nom: "Chloé Test",
      role: "Émetteur",
    });
  });

  it("coordonnées depuis la fiche gestionnaire, sinon la résidence", () => {
    expect(findGestionnaire(bon, contacts)).toEqual({
      nom: "Bruno Exemple",
      role: "Gestionnaire",
      telephone: "06 00 00 00 06",
      mail: "bruno@example.invalid",
      residence: "Les Oliviers Fictifs",
      contactId: "g1",
    });
    expect(
      findGestionnaire(
        {
          ...bon,
          residence: "Clos Imaginaire",
          adresse: { rue: "", ville: "Cannes" },
        },
        contacts,
      ),
    ).toMatchObject({
      nom: "Chloé Test",
      role: "Émetteur",
      telephone: "06 00 00 00 04",
      contactId: "r2",
    });
    expect(
      findGestionnaire({ ...bon, residence: "Inconnue" }, contacts),
    ).toBeNull();
    const lie = [
      ...contacts,
      c({
        id: "r4",
        cat: "Résidences",
        nom: "Le Parc Test",
        bailleur: "Erilia",
        gestionnaireContactId: "g1",
      }),
    ];
    expect(
      findGestionnaire({ ...bon, residence: "Le Parc Test" }, lie),
    ).toMatchObject({
      nom: "Bruno Exemple",
      telephone: "06 00 00 00 06",
      contactId: "g1",
    });
  });
});
