import {
  champsChanges,
  egal,
  fusionnerListe,
  rebaser,
  resoudre,
} from "./conflits";

describe("egal", () => {
  it("ignore l'ordre des clés et les champs vides", () => {
    expect(egal({ a: 1, b: null }, { a: 1 })).toBe(true);
    expect(egal({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(egal(undefined, null)).toBe(true);
    expect(egal([1, 2], [2, 1])).toBe(false);
  });
});

describe("champsChanges", () => {
  it("liste seulement les champs modifiés", () => {
    expect(
      champsChanges(
        { constat: "a", travaux: "b", lignes: [{ q: 1 }] },
        { constat: "a", travaux: "c", lignes: [{ q: 1 }] },
      ),
    ).toEqual(["travaux"]);
  });
});

describe("resoudre", () => {
  it("liste à fusionner pour cette écriture : ajout gardé avec les changements d'ailleurs (N6)", () => {
    const r = resoudre({ assignedTo: ["A"] }, { assignedTo: ["A", "O"] }, { assignedTo: ["A", "C"] }, ["assignedTo"]);
    expect(r).toEqual({ aEcrire: { assignedTo: ["A", "C", "O"] }, conflits: [] });
  });
  const base = { constat: "fuite", travaux: "", photos: ["p1"] };

  it("écrit un champ que personne d'autre n'a touché", () => {
    const r = resoudre(base, { travaux: "joint changé" }, { ...base, constat: "fuite WC" });
    expect(r).toEqual({ aEcrire: { travaux: "joint changé" }, conflits: [] });
  });

  it("pas de conflit si l'autre a mis la même chose", () => {
    const r = resoudre(base, { constat: "fuite WC" }, { ...base, constat: "fuite WC" });
    expect(r.conflits).toEqual([]);
  });

  it("conflit si le même champ a changé des deux côtés", () => {
    const r = resoudre(
      base,
      { constat: "fuite évier", travaux: "joint" },
      { ...base, constat: "fuite WC" },
    );
    expect(r).toEqual({ aEcrire: { travaux: "joint" }, conflits: ["constat"] });
  });

  it("additionne les photos ajoutées des deux côtés", () => {
    const r = resoudre(
      base,
      { photos: ["p1", "p2"] },
      { ...base, photos: ["p1", "p3"] },
    );
    expect(r).toEqual({ aEcrire: { photos: ["p1", "p3", "p2"] }, conflits: [] });
  });
});

describe("fusionnerListe", () => {
  it("garde les retraits faits ici et les ajouts faits ailleurs", () => {
    expect(fusionnerListe(["a", "b"], ["b"], ["a", "b", "c"])).toEqual(["b", "c"]);
  });
  it("compare les photos par valeur", () => {
    expect(
      fusionnerListe([{ path: "x" }], [{ path: "x" }, { path: "y" }], [{ path: "x" }]),
    ).toEqual([{ path: "x" }, { path: "y" }]);
  });
});

describe("rebaser", () => {
  it("prend les changements d'ailleurs et garde ceux d'ici", () => {
    const base = { constat: "a", travaux: "b", objet: "c" };
    const { fiche, conflits } = rebaser(
      base,
      { ...base, travaux: "ici" },
      { ...base, constat: "bureau" },
    );
    expect(fiche).toEqual({ constat: "bureau", travaux: "ici", objet: "c" });
    expect(conflits).toEqual([]);
  });

  it("signale le champ changé des deux côtés et garde la valeur d'ici", () => {
    const base = { constat: "a", travaux: "b" };
    const { fiche, conflits } = rebaser(
      base,
      { ...base, constat: "ici" },
      { ...base, constat: "bureau", travaux: "bureau" },
    );
    expect(fiche).toEqual({ constat: "ici", travaux: "bureau" });
    expect(conflits).toEqual(["constat"]);
  });
});

describe("idDuBon", () => {
  it("même bon = même id, quelle que soit l'écriture", () => {
    const { idDuBon } = jest.requireActual("./conflits");
    expect(idDuBon("CDC Habitat", "F01/Y16364")).toBe("bt-cdc-habitat-f01_2fy16364");
    expect(idDuBon("cdc habitat ", " f01/y16364")).toBe(idDuBon("CDC Habitat", "F01/Y16364"));
    expect(idDuBon("Érilia", "123")).toBe("bt-erilia-123");
  });

  it("n° simple (lettres, chiffres) : id inchangé", () => {
    const { idDuBon, idDuBonAncien } = jest.requireActual("./conflits");
    for (const n of ["123", "BT2024A", "f01y16364", "12 345"])
      expect(idDuBon("Erilia", n)).toBe(idDuBonAncien("Erilia", n));
  });

  it("ponctuation différente = bons différents", () => {
    const { idDuBon, idDuBonAncien } = jest.requireActual("./conflits");
    expect(idDuBon("Erilia", "12/345")).not.toBe(idDuBon("Erilia", "12-345"));
    expect(idDuBon("Erilia", "12.345")).not.toBe(idDuBon("Erilia", "12/345"));
    expect(idDuBon("Erilia", "12 345")).not.toBe(idDuBon("Erilia", "12-345"));
    expect(idDuBon("Erilia", "12-345")).toBe("bt-erilia-12_2d345");
    // l'ancien id les confondait (encore vérifié à la création)
    expect(idDuBonAncien("Erilia", "12/345")).toBe(idDuBonAncien("Erilia", "12-345"));
    // autre bailleur = autre bon
    expect(idDuBon("Erilia", "123")).not.toBe(idDuBon("CDC Habitat", "123"));
  });
});

describe("totauxApres", () => {
  it("recalcule avec les lignes et le taux du serveur après fusion", () => {
    const { totauxApres } = jest.requireActual("./conflits");
    const lignes = [{ quantite: 2, prixUnitaireHT: 50 }];
    // Le taux a changé ailleurs (20 %) ; ici seules les lignes changent
    expect(totauxApres({ lignes: [], tauxTVA: 20 }, { lignes })).toEqual({
      totalHT: 100,
      totalTTC: 120,
    });
    // Ici le taux change, les lignes viennent du serveur
    expect(totauxApres({ lignes, tauxTVA: 10 }, { tauxTVA: 5.5 })).toEqual({
      totalHT: 100,
      totalTTC: 105.5,
    });
    // Totaux calculés sur le téléphone à l'ancien taux : remplacés
    expect(
      totauxApres({ lignes, tauxTVA: 20 }, { lignes, totalHT: 100, totalTTC: 110 }),
    ).toEqual({ totalHT: 100, totalTTC: 120 });
    expect(totauxApres({}, { constat: "x" })).toEqual({});
  });
});
