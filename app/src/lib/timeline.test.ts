import { placer, plageHeures } from "./timeline";

const j0 = new Date(2026, 11, 14, 0, 0).getTime();
const h = (heure: number, min = 0) => j0 + (heure * 60 + min) * 60_000;

describe("timeline", () => {
  it("place un rendez-vous à son heure", () => {
    expect(placer([{ id: "a", start: h(8), end: h(9, 30) }], j0, 6)).toEqual([
      { id: "a", debutMin: 120, dureeMin: 90, colonne: 0, colonnes: 1 },
    ]);
  });
  it("durée minimale pour un rendez-vous sans fin", () => {
    expect(
      placer([{ id: "a", start: h(8), end: h(8) }], j0, 6)[0].dureeMin,
    ).toBe(30);
  });
  it("côte à côte quand ils se chevauchent, pleine largeur sinon", () => {
    const p = placer(
      [
        { id: "a", start: h(8), end: h(10) },
        { id: "b", start: h(9), end: h(11) },
        { id: "c", start: h(10), end: h(10, 30) },
        { id: "d", start: h(14), end: h(15) },
      ],
      j0,
      6,
    );
    const by = Object.fromEntries(p.map((x) => [x.id, x]));
    expect([by.a.colonne, by.b.colonne, by.c.colonne]).toEqual([0, 1, 0]);
    expect(by.a.colonnes).toBe(2);
    expect(by.c.colonnes).toBe(2);
    expect(by.d).toMatchObject({ colonne: 0, colonnes: 1 });
  });
  it("élargit la plage pour un rendez-vous tôt ou tard", () => {
    expect(plageHeures([], j0)).toEqual({ debut: 6, fin: 22 });
    expect(
      plageHeures([{ id: "a", start: h(5, 30), end: h(23, 15) }], j0),
    ).toEqual({ debut: 5, fin: 24 });
  });
});
