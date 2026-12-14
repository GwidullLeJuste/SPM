import {
  COULEURS_TECH,
  PALETTE_TECH,
  COULEURS_RESERVEES,
  couleurBon,
  couleurTropProche,
  ecartCouleurs,
  initiales,
  troisLettres,
  techsDuBon,
} from "./technicien";

const users = new Map([
  ["a", { uid: "a", displayName: "Ludwig", color: "#E8590C" }],
  ["b", { uid: "b", displayName: "Romain Test", color: undefined }],
]);

describe("technicien", () => {
  it("couleur du premier assigné qui en a une", () => {
    expect(couleurBon(["b", "a"], users)).toBe("#E8590C");
    expect(couleurBon([], users)).toBeNull();
    expect(couleurBon(["x"], users)).toBeNull();
  });
  it("ignore les inconnus", () => {
    expect(techsDuBon(["x", "a"], users).map((u) => u.uid)).toEqual(["a"]);
  });
  it("troisLettres", () => {
    expect(troisLettres("Romain Test")).toBe("ROM");
    expect(troisLettres("Léa")).toBe("LÉA");
    expect(troisLettres("Al")).toBe("AL");
    expect(troisLettres(" ")).toBe("?");
  });

  it("initiales", () => {
    expect(initiales("Ludwig")).toBe("L");
    expect(initiales("Romain Test")).toBe("RT");
    expect(initiales(" ")).toBe("?");
  });
});

describe("couleurs des techniciens", () => {
  it("propose au moins 12 couleurs, toutes différentes", () => {
    expect(COULEURS_TECH.length).toBeGreaterThanOrEqual(12);
    for (let i = 0; i < PALETTE_TECH.length; i++)
      for (let j = i + 1; j < PALETTE_TECH.length; j++)
        expect(ecartCouleurs(PALETTE_TECH[i], PALETTE_TECH[j])).toBeGreaterThan(
          15,
        );
  });

  it("ne propose aucune couleur réservée de l'agenda (rouge, gris, bleu, rose, vert clair, orange)", () => {
    for (const hex of PALETTE_TECH)
      for (const r of COULEURS_RESERVEES)
        expect(ecartCouleurs(hex, r)).toBeGreaterThanOrEqual(30);
  });

  it("refuse une couleur trop proche de celle d’un collègue, pas la sienne", () => {
    const equipe = [
      { uid: "a", displayName: "A", color: "#1F6FEB" },
      { uid: "b", displayName: "B", color: "#2F9E44" },
    ];
    expect(couleurTropProche("#3F51B5", "b", equipe)?.uid).toBe("a"); // indigo près du bleu
    expect(couleurTropProche("#3F51B5", "a", equipe)).toBeNull(); // sa propre couleur ne compte pas
    expect(couleurTropProche("#E53935", "b", equipe)).toBeNull();
  });
});
