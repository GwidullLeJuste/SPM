import { debutEnDirect, reunir, trouveDansArchives } from "./archives";

describe("archives", () => {
  it("début de la période en direct : minuit, 12 mois avant", () => {
    const now = new Date(2026, 11, 16, 7, 30).getTime();
    expect(debutEnDirect(now)).toBe(new Date(2025, 11, 16).getTime());
  });
  it("même valeur toute la journée", () => {
    expect(debutEnDirect(new Date(2026, 11, 16, 0, 1).getTime())).toBe(
      debutEnDirect(new Date(2026, 11, 16, 23, 59).getTime()),
    );
  });
  it("réunit sans doublon, plus récent d'abord", () => {
    const r = reunir(
      [{ id: "a", createdAt: 2 }],
      [
        { id: "a", createdAt: 9 },
        { id: "b", createdAt: 5 },
      ],
    );
    expect(r.map((x) => x.id)).toEqual(["b", "a"]);
    expect(r[1].createdAt).toBe(2);
  });
  it("archives : seulement n° de bon ou locataire", () => {
    const bon = {
      numeroBon: "2024 128027",
      locataire: { nom: "Mme Pérez" },
      residence: "Les Oliviers",
    };
    expect(trouveDansArchives(bon, "128027")).toBe(true);
    expect(trouveDansArchives(bon, "2024128027")).toBe(true);
    expect(trouveDansArchives(bon, "perez")).toBe(true);
    expect(trouveDansArchives(bon, "oliviers")).toBe(false);
    expect(trouveDansArchives(bon, "")).toBe(false);
  });
});
