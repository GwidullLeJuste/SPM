import {
  avecLesAutres,
  basculer,
  devinerTypesLieux,
  MAX_CHOIX,
  listeSure,
  texteChoix,
} from "./types-lieux";

describe("types et lieux d'une attestation", () => {
  it("bascule un choix, sans doublon (accents et majuscules ignorés)", () => {
    expect(basculer([], "Séjour")).toEqual(["Séjour"]);
    expect(basculer(["Séjour"], "sejour")).toEqual([]);
    expect(basculer(["Séjour"], "  ")).toEqual(["Séjour"]);
    expect(basculer(["Séjour"], " Chambre 2 ")).toEqual(["Séjour", "Chambre 2"]);
  });

  it("limite le nombre et la longueur des choix", () => {
    const plein = Array.from({ length: MAX_CHOIX }, (_, i) => `L${i}`);
    expect(basculer(plein, "Autre")).toHaveLength(MAX_CHOIX);
    expect(basculer([], "x".repeat(200))[0]).toHaveLength(60);
  });

  it("garde à la fin les choix tapés à la main", () => {
    expect(avecLesAutres(["Séjour", "Cuisine"], ["cuisine", "Chambre 2"])).toEqual([
      "Séjour",
      "Cuisine",
      "Chambre 2",
    ]);
  });

  it("devine le type et le lieu dans l'objet du bon", () => {
    expect(devinerTypesLieux("Remplacement moteur volet roulant séjour")).toEqual({
      typesElement: ["Volet roulant"],
      lieux: ["Séjour"],
    });
    expect(devinerTypesLieux("Poignée porte-fenêtre arrachée")).toEqual({
      typesElement: ["Porte-fenêtre"],
      lieux: [],
    });
    expect(
      devinerTypesLieux("Crémone fenêtre séjour cassée, volet chambre et cuisine"),
    ).toEqual({ typesElement: ["Fenêtre"], lieux: ["Séjour", "Cuisine", "Chambre"] });
    expect(devinerTypesLieux("Ferme-porte hall d’entrée à remplacer", "Bât A")).toEqual({
      typesElement: ["Ferme-porte"],
      lieux: ["Hall"],
    });
    expect(devinerTypesLieux(undefined, "")).toEqual({ typesElement: [], lieux: [] });
  });

  it("écrit la liste en texte court", () => {
    expect(texteChoix(["Volet roulant", " ", "Fenêtre"])).toBe("Volet roulant, Fenêtre");
    expect(texteChoix(undefined)).toBe("");
  });

  it("ne garde que des textes sûrs venant de la base", () => {
    expect(listeSure([{ a: 1 }, 3, " Séjour ", "", "séjour", "x".repeat(100)])).toEqual([
      "Séjour",
      "x".repeat(60),
    ]);
    expect(listeSure("Séjour")).toEqual([]);
    expect(listeSure(undefined)).toEqual([]);
  });
});
