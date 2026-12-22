import { cadrageDe, DEFAUT, lireReglages } from "./reglages-affichage";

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
    ).toEqual({
      ...DEFAUT,
      fondEcran: "photo",
      flouPhoto: false,
      apparence: "sombre",
    });
    expect(lireReglages('{"fondEcran":"marine","flouPhoto":"non"}')).toEqual(
      DEFAUT,
    );
  });

  it("garde un cadrage correct et écarte un cadrage abîmé", () => {
    const cadrage = {
      photo: "a.jpg",
      largeur: 4000,
      hauteur: 3000,
      portrait: { x: 0.3, y: 0.5, zoom: 2 },
      paysage: null,
    };
    expect(lireReglages(JSON.stringify({ cadrage })).cadrage).toEqual(cadrage);
    for (const faux of [
      { ...cadrage, largeur: 0 },
      { ...cadrage, hauteur: null },
      { ...cadrage, photo: 3 },
      [],
      "x",
    ])
      expect(
        lireReglages(JSON.stringify({ cadrage: faux })).cadrage,
      ).toBeNull();
    expect(
      lireReglages(
        JSON.stringify({
          cadrage: { ...cadrage, portrait: { x: 4, y: 0.5, zoom: 2 } },
        }),
      ).cadrage?.portrait,
    ).toBeNull();
  });

  it("ne sert jamais le cadrage d'une autre photo", () => {
    const cadrage = {
      photo: "a.jpg",
      largeur: 4,
      hauteur: 3,
      portrait: null,
      paysage: null,
    };
    expect(cadrageDe(cadrage, "file:///cache/fond-ecran/a.jpg")).toBe(cadrage);
    expect(cadrageDe(cadrage, "file:///cache/fond-ecran/b.jpg")).toBeNull();
    expect(cadrageDe(cadrage, null)).toBeNull();
  });
});
