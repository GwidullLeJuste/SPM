import type { Contact } from "@/types/models";

import {
  champsLus,
  codePostalDe,
  completerDepuisAnnuaire,
  ouvrirDetails,
  reprisPerimes,
} from "./saisie-bon";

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
    adresse: "1 rue Exemple, 06000 Nice",
    ville: "Nice",
  }),
  c({
    id: "l1",
    cat: "Locataires",
    nom: "Dupont Jean",
    residence: "Les Oliviers Fictifs",
    adresse: "3 rue Exemple, 06100 Nice",
    ville: "Nice",
    tels: [
      { label: "Fixe", numero: "04 00 00 00 01" },
      { label: "Portable", numero: "06 00 00 00 02" },
    ],
  }),
];

const bon = (p: {
  nom?: string;
  tel?: string;
  residence?: string;
  cp?: string;
}) => ({
  bailleur: "Erilia",
  residence: p.residence ?? "",
  adresse: { rue: "", ville: "Nice", codePostal: p.cp },
  locataire: p.nom ? { nom: p.nom, telephone: p.tel } : null,
});

describe("champsLus", () => {
  it("liste les champs remplis par la lecture", () => {
    expect(
      champsLus({
        numeroBon: "123",
        bailleur: "Erilia",
        adresse: { ville: "Nice", rue: " " },
        locataire: { nom: "Dupont" },
        delaiJours: 0,
      }),
    ).toEqual(["bailleur", "numero", "ville", "delai", "locNom"]);
  });
  it("ouvre les détails seulement si un détail a été lu", () => {
    expect(ouvrirDetails(["bailleur", "numero"])).toBe(false);
    expect(ouvrirDetails(["numero", "residence"])).toBe(true);
  });
});

describe("codePostalDe", () => {
  it("trouve le code postal dans une adresse", () => {
    expect(codePostalDe("12 av X, 06400 Cannes")).toBe("06400");
    expect(codePostalDe("Cannes")).toBeNull();
    expect(codePostalDe(undefined)).toBeNull();
  });
});

describe("completerDepuisAnnuaire", () => {
  it("reprend le portable et le code postal de la fiche locataire", () => {
    expect(
      completerDepuisAnnuaire(
        bon({
          nom: "Jean Dupont",
          residence: "Résidence Les Oliviers Fictifs",
        }),
        contacts,
      ),
    ).toEqual({ telephone: "06 00 00 00 02", codePostal: "06100" });
  });
  it("ne remplace pas ce qui est déjà saisi", () => {
    expect(
      completerDepuisAnnuaire(
        bon({ nom: "Jean Dupont", tel: "07 11", cp: "06200" }),
        contacts,
      ),
    ).toEqual({});
  });
  it("prend le code postal de la résidence sans locataire connu", () => {
    expect(
      completerDepuisAnnuaire(
        bon({ residence: "Les Oliviers Fictifs" }),
        contacts,
      ),
    ).toEqual({ codePostal: "06000" });
  });
  it("ne trouve rien sans annuaire", () => {
    expect(completerDepuisAnnuaire(bon({ nom: "Jean Dupont" }), [])).toEqual(
      {},
    );
  });
});

describe("reprisPerimes", () => {
  const origine = { locTel: "annuaire", codePostal: "annuaire" } as const;
  it("nouveau locataire : téléphone et code postal de l'annuaire à effacer", () => {
    expect(reprisPerimes("locNom", origine)).toEqual(["locTel", "codePostal"]);
  });
  it("nouvelle résidence : seulement le code postal", () => {
    expect(reprisPerimes("residence", origine)).toEqual(["codePostal"]);
  });
  it("garde ce qui a été lu sur le bon ou saisi", () => {
    expect(reprisPerimes("locNom", { locTel: "lu", codePostal: "lu" })).toEqual(
      [],
    );
    expect(reprisPerimes("residence", {})).toEqual([]);
  });
});
