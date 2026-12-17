import {
  bonRef,
  locataireLabel,
  numeroBonCourt,
  numeroUrgence,
  objetCourt,
  quiOuOu,
} from "./bonLabels";

describe("bonLabels", () => {
  it("numéro de bon", () => {
    expect(numeroBonCourt("2026 130400")).toBe("BT 2026 130400");
    expect(numeroBonCourt("OS-26-130659")).toBe("OS-26-130659");
  });

  it("urgence", () => {
    expect(bonRef({ numeroBon: "URG-20261212-143000", urgence: true })).toBe(
      "Sans bon",
    );
    expect(bonRef({ numeroBon: "2026 1" })).toBe("BT 2026 1");
    expect(numeroUrgence(new Date(2026, 11, 12, 14, 30, 5))).toBe(
      "URG-20261212-143005",
    );
  });

  it("locataire ou type de lieu", () => {
    expect(
      locataireLabel({
        locataire: { nom: "Mme Martin Claire" },
        lieuType: "logement_occupe",
      }),
    ).toBe("Mme Martin Claire");
    expect(
      locataireLabel({ locataire: null, lieuType: "parties_communes" }),
    ).toBe("Parties communes");
    expect(locataireLabel({ locataire: null, lieuType: "logement_vide" })).toBe(
      "Logement vide",
    );
  });

  it("objet court", () => {
    expect(objetCourt("Serrure porte palière bloquée")).toBe(
      "Serrure porte palière bloquée",
    );
    expect(
      objetCourt(
        "REMPLACEMENT SERRURE PORTE PALIERE. MERCI DE CONTACTER LE LOCATAIRE",
      ),
    ).toBe("Remplacement serrure porte paliere");
    expect(
      objetCourt(
        "Volet roulant chambre bloqué, merci de prévenir la gardienne avant passage",
      ),
    ).toBe("Volet roulant chambre bloqué");
    expect(
      objetCourt("Cylindre porte d’entrée à remplacer (perte de clés)"),
    ).toBe("Cylindre porte d’entrée à remplacer");
    const long = objetCourt(
      "Remise en état complète des menuiseries extérieures et intérieures du logement",
    );
    expect(long.length).toBeLessThanOrEqual(42);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("quiOuOu", () => {
  it("donne le locataire, sinon l’endroit des parties communes", () => {
    expect(
      quiOuOu({
        locataire: { nom: "Mme Test" },
        lieuType: "logement_occupe",
        adresse: { rue: "1 rue X, Bât A, Apt 3", ville: "" },
      }),
    ).toBe("Mme Test");
    expect(
      quiOuOu({
        locataire: null,
        lieuType: "parties_communes",
        adresse: { rue: "1 rue X, Bât A, hall", ville: "" },
      }),
    ).toBe("Parties communes · Bât A, hall");
    expect(
      quiOuOu({
        locataire: null,
        lieuType: "parties_communes",
        adresse: { rue: "1 rue X", ville: "" },
      }),
    ).toBe("Parties communes");
    expect(
      quiOuOu({
        locataire: null,
        lieuType: "parties_communes",
        endroit: "Local poubelles",
        adresse: { rue: "1 rue X, Bât A", ville: "" },
      }),
    ).toBe("Parties communes · Local poubelles");
  });
});
