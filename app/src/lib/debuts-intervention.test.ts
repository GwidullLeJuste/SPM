import { lireDebuts, noterDebut } from "./debuts-intervention";

const J = 24 * 3600_000;

describe("noterDebut", () => {
  it("ajoute ou remplace l'heure du bon", () => {
    expect(noterDebut({}, "a", 10 * J)).toEqual({ a: 10 * J });
    expect(noterDebut({ a: 9 * J }, "a", 10 * J)).toEqual({ a: 10 * J });
  });
  it("oublie les débuts de plus d'une semaine", () => {
    expect(noterDebut({ vieux: 2 * J, recent: 8 * J }, "a", 10 * J)).toEqual({
      recent: 8 * J,
      a: 10 * J,
    });
  });
});

describe("lireDebuts", () => {
  it("relit le JSON enregistré et ignore le reste", () => {
    expect(lireDebuts('{"a":5,"b":"x"}')).toEqual({ a: 5 });
    expect(lireDebuts(null)).toEqual({});
    expect(lireDebuts("pas du json")).toEqual({});
    expect(lireDebuts("[1,2]")).toEqual({});
  });
});
