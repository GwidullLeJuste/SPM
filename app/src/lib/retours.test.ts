import {
  erreurTexteRetour,
  RETOUR_TEXTE_MAX,
  retourOuvert,
  texteContexte,
  trierRetours,
} from "./retours";

describe("retours", () => {
  it("texte : ni vide ni trop long", () => {
    expect(erreurTexteRetour("  ")).toBe("Décrivez en quelques mots.");
    expect(erreurTexteRetour("Le bouton PDF ne marche pas")).toBeNull();
    expect(erreurTexteRetour("x".repeat(RETOUR_TEXTE_MAX + 1))).toMatch(
      /au plus/,
    );
  });

  it("ouverts d'abord, puis du plus récent", () => {
    const l = trierRetours([
      { id: "a", statut: "fait" as const, createdAt: 30 },
      { id: "b", statut: "nouveau" as const, createdAt: 10 },
      { id: "c", statut: "vu" as const, createdAt: 20 },
    ]);
    expect(l.map((r) => r.id)).toEqual(["c", "b", "a"]);
    expect(retourOuvert({ statut: "refuse" })).toBe(false);
  });

  it("contexte lisible", () => {
    expect(
      texteContexte({
        appareil: "iPhone 15",
        plateforme: "ios 18.2",
        version: "1.0.0",
      }),
    ).toBe("iPhone 15 · ios 18.2 · version 1.0.0");
    expect(
      texteContexte({ appareil: "", plateforme: "web", version: "" }),
    ).toBe("web");
  });
});
