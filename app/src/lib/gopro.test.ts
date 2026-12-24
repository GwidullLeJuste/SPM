import { goproPermise, messageGopro, photosDeLaListe } from "./gopro";

const liste = (fs: unknown, d: unknown = "100GOPRO") =>
  JSON.stringify({ id: "1", media: [{ d, fs }] });

describe("goproPermise", () => {
  it("seulement le compte de Ludwig, jamais les autres patrons", () => {
    expect(goproPermise({ voitPlantages: true })).toBe(true);
    expect(goproPermise({})).toBe(false);
    expect(goproPermise({ role: "admin" } as object)).toBe(false);
    expect(
      goproPermise({ voitPlantages: "oui" } as unknown as {
        voitPlantages: boolean;
      }),
    ).toBe(false);
    expect(goproPermise(null)).toBe(false);
  });
});

describe("photosDeLaListe", () => {
  it("photos seulement, la plus récente d'abord", () => {
    const json = liste([
      { n: "GOPR0001.JPG", cre: "100", s: "1" },
      { n: "GX010002.MP4", cre: "200" },
      { n: "GOPR0003.JPG", cre: "300" },
    ]);
    expect(photosDeLaListe(json).map((p) => p.chemin)).toEqual([
      "100GOPRO/GOPR0003.JPG",
      "100GOPRO/GOPR0001.JPG",
    ]);
  });

  it("même heure (rafale rapide) : le n° le plus grand d'abord", () => {
    const json = liste([
      { n: "GOPR0001.JPG", cre: "100" },
      { n: "GOPR0002.JPG", cre: "100" },
    ]);
    expect(photosDeLaListe(json)[0].chemin).toBe("100GOPRO/GOPR0002.JPG");
  });

  it("noms inattendus laissés de côté", () => {
    expect(
      photosDeLaListe(
        liste([
          { n: "../x.JPG" },
          { n: "a.JPG?b" },
          { n: "a b.JPG" },
          {},
          null,
        ]),
      ),
    ).toEqual([]);
    expect(photosDeLaListe(liste([{ n: "a.JPG" }], ".."))).toEqual([]);
  });

  it("réponse illisible ou carte vide : aucune photo", () => {
    for (const j of [
      "",
      "<html>",
      "null",
      "[]",
      "{}",
      '{"media":{}}',
      '{"media":[null]}',
    ])
      expect(photosDeLaListe(j)).toEqual([]);
  });
});

it("code inconnu : un message quand même", () => {
  expect(messageGopro("introuvable")).toMatch(/introuvable/);
  expect(messageGopro("zzz")).toMatch(/Réessayez/);
});
