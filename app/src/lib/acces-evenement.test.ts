import { codesAvecNouveau, fichesPourCode } from "./acces";
import type { Contact } from "@/types/models";

describe("codesAvecNouveau", () => {
  it("ajoute un nouveau libellé", () => {
    expect(
      codesAvecNouveau([{ label: "Portail", code: "1234" }], "Bât A", "5678"),
    ).toEqual([
      { label: "Portail", code: "1234" },
      { label: "Bât A", code: "5678" },
    ]);
  });
  it("met à jour le code du même libellé", () => {
    expect(
      codesAvecNouveau(
        [{ label: "Portail", code: "1234" }],
        " portail ",
        "9999",
      ),
    ).toEqual([{ label: "Portail", code: "9999" }]);
  });
  it("ne change rien si le code est déjà là", () => {
    expect(
      codesAvecNouveau([{ label: "Portail", code: "1234" }], "Portail", "1234"),
    ).toBeNull();
    expect(codesAvecNouveau([], "Portail", " ")).toBeNull();
  });
  it("libellé vide : « Code »", () => {
    expect(codesAvecNouveau([], "", "42")).toEqual([
      { label: "Code", code: "42" },
    ]);
  });
});

describe("fichesPourCode", () => {
  const fiche = (id: string, cat: Contact["cat"], nom: string) =>
    ({
      id,
      cat,
      nom,
      adresse: "",
      searchText: nom.toLowerCase(),
      codes: [],
    }) as unknown as Contact;
  const liste = [
    fiche("1", "Locataires", "Martin Les Pins"),
    fiche("2", "Résidences", "Les Pins"),
    fiche("3", "Gestionnaires", "Les Pins gestion"),
  ];
  it("résidences d'abord, sans les autres catégories", () => {
    expect(fichesPourCode(liste, "pins").map((c) => c.id)).toEqual(["2", "1"]);
  });
  it("rien sous deux lettres", () => {
    expect(fichesPourCode(liste, "p")).toEqual([]);
  });
});
