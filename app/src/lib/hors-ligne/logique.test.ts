import {
  avecEnAttenteDoc,
  avecEnAttenteListe,
  choisir,
  erreurDefinitive,
  fusionner,
  texteBandeau,
  type Op,
} from "./logique";

const op = (o: Partial<Op> & Pick<Op, "type" | "chemin">): Op =>
  ({ id: Math.random().toString(), cree: 1, ...o }) as Op;

describe("hors connexion", () => {
  it("fusionne les clés avec point", () => {
    expect(
      fusionner({ a: 1, rdv: { start: 1, end: 2 } }, { "rdv.start": 5, b: 2 }),
    ).toEqual({ a: 1, b: 2, rdv: { start: 5, end: 2 } });
  });

  it("document : création, mises à jour puis suppression", () => {
    const ops = [
      op({
        type: "set",
        chemin: "reports/r1",
        data: { constat: "a", status: "brouillon" },
      }),
      op({ type: "update", chemin: "reports/r1", data: { constat: "b" } }),
      op({ type: "update", chemin: "reports/r2", data: { constat: "x" } }),
    ];
    expect(avecEnAttenteDoc("reports", "r1", null, ops)).toEqual({
      id: "r1",
      constat: "b",
      status: "brouillon",
    });
    expect(
      avecEnAttenteDoc("reports", "r1", null, [
        ...ops,
        op({ type: "delete", chemin: "reports/r1" }),
      ]),
    ).toBeNull();
  });

  it("liste : modifiée, complétée (documents), jamais pour les bons", () => {
    const liste = [{ id: "r2", constat: "old" }];
    const ops = [
      op({ type: "update", chemin: "reports/r2", data: { constat: "new" } }),
      op({ type: "set", chemin: "reports/r3", data: { constat: "n" } }),
    ];
    expect(avecEnAttenteListe("reports", liste, ops)).toEqual([
      { id: "r3", constat: "n" },
      { id: "r2", constat: "new" },
    ]);
    expect(
      avecEnAttenteListe(
        "workOrders",
        [],
        [op({ type: "set", chemin: "workOrders/w", data: {} })],
      ),
    ).toEqual([]);
    expect(
      avecEnAttenteListe("reports", liste, [
        op({
          type: "fichier",
          chemin: "reports/r2/p.jpg",
          local: "f",
          contentType: "image/jpeg",
        } as never),
      ]),
    ).toEqual(liste);
  });

  it("hors ligne, un résultat vide ne remplace pas les données gardées", () => {
    expect(choisir([], [{ id: 1 }], false)).toEqual({
      valeur: [{ id: 1 }],
      aGarder: false,
    });
    expect(choisir(null, { id: 1 }, false).valeur).toEqual({ id: 1 });
    expect(choisir([], [{ id: 1 }], true)).toEqual({
      valeur: [],
      aGarder: true,
    });
    expect(choisir([{ id: 2 }], [{ id: 1 }], false).valeur).toEqual([
      { id: 2 },
    ]);
  });

  it("erreurs et bandeau", () => {
    expect(erreurDefinitive("permission-denied")).toBe(true);
    expect(erreurDefinitive("unavailable")).toBe(false);
    expect(texteBandeau(true, 0)).toBeNull();
    expect(texteBandeau(false, 0)).toBe(
      "Hors connexion · tout est enregistré sur le téléphone",
    );
    expect(texteBandeau(false, 3)).toBe(
      "Hors connexion · 3 modifications en attente d'envoi",
    );
    expect(texteBandeau(true, 1)).toBe(
      "Envoi en cours · 1 modification en attente d'envoi",
    );
  });
});
