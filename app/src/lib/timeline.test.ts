import { limiterColonnes, placer, plageHeures } from "./timeline";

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
    // Jour vide : seulement la journée de travail (7 h – 19 h), pour planifier sans défiler
    expect(plageHeures([], j0)).toEqual({ debut: 7, fin: 19 });
    expect(
      plageHeures([{ id: "b", start: h(10), end: h(11) }], j0),
    ).toEqual({ debut: 6, fin: 22 });
    expect(
      plageHeures([{ id: "a", start: h(5, 30), end: h(23, 15) }], j0),
    ).toEqual({ debut: 5, fin: 24 });
  });
});

describe("limiterColonnes", () => {
  const p = (
    id: string,
    debutMin: number,
    dureeMin: number,
    colonne: number,
    colonnes: number,
  ) => ({
    id,
    debutMin,
    dureeMin,
    colonne,
    colonnes,
  });
  it("ne change rien quand tout tient", () => {
    const places = [p("a", 0, 60, 0, 2), p("b", 0, 60, 1, 2)];
    expect(limiterColonnes(places, 2)).toEqual({ places, paquets: [] });
  });
  it("réunit les colonnes en trop dans un paquet « +N »", () => {
    const r = limiterColonnes(
      [
        p("a", 0, 60, 0, 4),
        p("b", 0, 60, 1, 4),
        p("c", 30, 60, 2, 4),
        p("d", 30, 30, 3, 4),
      ],
      2,
    );
    expect(r.places).toEqual([p("a", 0, 60, 0, 2)]);
    expect(r.paquets).toEqual([
      {
        ids: ["b", "c", "d"],
        debutMin: 0,
        dureeMin: 90,
        colonne: 1,
        colonnes: 2,
      },
    ]);
  });
  it("un seul rendez-vous en trop à cette heure : affiché normalement", () => {
    const r = limiterColonnes(
      [
        p("a", 0, 120, 0, 3),
        p("b", 0, 30, 1, 3),
        p("c", 0, 30, 2, 3),
        p("d", 60, 30, 1, 3),
      ],
      2,
    );
    expect(r.paquets.map((x) => x.ids)).toEqual([["b", "c"]]);
    expect(r.places).toContainEqual(p("d", 60, 30, 1, 2));
  });
  it("rien à placer", () => {
    expect(limiterColonnes([], 2)).toEqual({ places: [], paquets: [] });
  });
  it("deux paquets séparés le matin et l'après-midi", () => {
    const r = limiterColonnes(
      [
        p("a", 0, 60, 0, 3),
        p("b", 0, 60, 1, 3),
        p("c", 0, 60, 2, 3),
        p("d", 480, 60, 0, 3),
        p("e", 480, 60, 1, 3),
        p("f", 480, 60, 2, 3),
      ],
      2,
    );
    expect(r.places.map((x) => x.id)).toEqual(["a", "d"]);
    expect(r.paquets).toEqual([
      { ids: ["b", "c"], debutMin: 0, dureeMin: 60, colonne: 1, colonnes: 2 },
      { ids: ["e", "f"], debutMin: 480, dureeMin: 60, colonne: 1, colonnes: 2 },
    ]);
  });
  it("une seule colonne : tout ce qui se chevauche devient un paquet", () => {
    const r = limiterColonnes([p("a", 0, 60, 0, 2), p("b", 0, 60, 1, 2)], 1);
    expect(r.places).toEqual([]);
    expect(r.paquets[0].ids).toEqual(["a", "b"]);
  });
});
