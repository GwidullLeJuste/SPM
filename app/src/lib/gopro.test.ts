import {
  goproPermise,
  memePhoto,
  messageGopro,
  photosACopier,
  photosDeLaListe,
} from "./gopro";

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

describe("photosACopier", () => {
  it("photos de la montre pas encore arrivées, jamais un nom inattendu", () => {
    const photos = [
      { path: "reports/r/photos/avant-u-1.jpg" },
      {
        path: "reports/r/photos/avant-u-2.jpg",
        gopro: "100GOPRO/GOPR0002.JPG",
      },
      {
        path: "reports/r/photos/apres-u-3.jpg",
        gopro: "100GOPRO/GOPR0003.JPG",
      },
      { path: "reports/r/photos/apres-u-4.jpg", gopro: "../GOPR0004.JPG" },
    ];
    expect(photosACopier(photos, new Set([photos[1].path]))).toEqual([
      { chemin: "100GOPRO/GOPR0003.JPG", path: photos[2].path },
    ]);
  });

  it("même nom mais autre jour : pas la même photo", () => {
    const pris = Date.UTC(2026, 11, 24, 9);
    const le = (ms: number) => ({ chemin: "x", prise: ms / 1000 });
    expect(memePhoto(le(pris + 3600_000), pris)).toBe(true);
    expect(memePhoto(le(pris - 3 * 86400_000), pris)).toBe(false);
    expect(memePhoto(le(0), pris)).toBe(false);
    expect(memePhoto(le(pris))).toBe(false);
  });
});
