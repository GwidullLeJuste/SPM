import { DEFAUT, lireReglages } from "./reglages-affichage";

describe("lireReglages", () => {
  it("rend le défaut sans réglage ou avec un texte abîmé", () => {
    expect(lireReglages(null)).toEqual(DEFAUT);
    expect(lireReglages("{")).toEqual(DEFAUT);
    expect(lireReglages("null")).toEqual(DEFAUT);
  });

  it("garde les valeurs connues et ignore les autres", () => {
    expect(
      lireReglages(
        '{"fondEcran":"photo","flouPhoto":false,"apparence":"sombre"}',
      ),
    ).toEqual({ fondEcran: "photo", flouPhoto: false, apparence: "sombre" });
    expect(lireReglages('{"fondEcran":"marine","flouPhoto":"non"}')).toEqual(
      DEFAUT,
    );
  });
});
