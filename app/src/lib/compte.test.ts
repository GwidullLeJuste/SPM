import { emailChange, emailValide, erreurNouveauMotDePasse } from "./compte";

describe("erreurNouveauMotDePasse", () => {
  it("demande 8 caractères", () => {
    expect(erreurNouveauMotDePasse("abc1", "abc1")).toMatch(/8/);
  });
  it("demande une lettre et un chiffre", () => {
    expect(erreurNouveauMotDePasse("abcdefgh", "abcdefgh")).toMatch(/chiffre/);
    expect(erreurNouveauMotDePasse("12345678", "12345678")).toMatch(/lettre/);
  });
  it("refuse l'ancien", () => {
    expect(erreurNouveauMotDePasse("abcd1234", "abcd1234", "abcd1234")).toMatch(
      /différent/,
    );
  });
  it("vérifie la confirmation", () => {
    expect(erreurNouveauMotDePasse("abcd1234", "abcd1235")).toMatch(/mêmes/);
  });
  it("accepte un bon mot de passe", () => {
    expect(erreurNouveauMotDePasse("Chantier2027", "Chantier2027", "x")).toBeNull();
  });
});

describe("adresse mail", () => {
  it("valide", () => {
    expect(emailValide("romain@exemple.fr")).toBe(true);
    expect(emailValide("romain@exemple")).toBe(false);
  });
  it("change", () => {
    expect(emailChange("A@b.fr", " a@B.fr ")).toBe(false);
    expect(emailChange("a@b.fr", "c@b.fr")).toBe(true);
  });
});
