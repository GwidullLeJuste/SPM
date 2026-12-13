import {
  champsModifies,
  erreursEntreprise,
  ibanDuRib,
  ibanValide,
  masquerRib,
  nettoyerEntreprise,
} from "./parametres";

// IBAN d'exemple publié dans la norme (fictif)
const IBAN_OK = "FR14 2004 1010 0505 0001 3M02 606";

describe("IBAN", () => {
  it("reconnaît un IBAN correct et refuse une faute de frappe", () => {
    expect(ibanValide(IBAN_OK)).toBe(true);
    expect(ibanValide("FR14 2004 1010 0505 0001 3M02 607")).toBe(false);
    expect(ibanValide("FR14 2004")).toBe(false);
  });

  it("retrouve l'IBAN dans le texte du RIB", () => {
    expect(ibanDuRib(`Banque X\nIBAN : ${IBAN_OK}\nBIC : ABCDFRPP`)).toBe(
      "FR1420041010050500013M02606",
    );
    expect(ibanDuRib("rien")).toBeNull();
  });

  it("masque le RIB sauf les 4 derniers caractères", () => {
    expect(masquerRib(`IBAN ${IBAN_OK}`)).toBe("FR14 •••• •••• •••• 2606");
    expect(masquerRib("")).toBe("");
  });
});

describe("erreursEntreprise", () => {
  it("exige sigle et nom, contrôle e-mail, IBAN et longueurs", () => {
    expect(
      erreursEntreprise({
        sigle: "S",
        nom: "N",
        rib: `IBAN ${IBAN_OK}`,
        email: "a@b.fr",
      }),
    ).toEqual({});
    const e = erreursEntreprise({
      sigle: "",
      nom: "N",
      email: "pas-un-mail",
      rib: "IBAN FR14 2004 1010 0505 0001 3M02 607",
      adresse: "x".repeat(201),
    });
    expect(Object.keys(e).sort()).toEqual(["adresse", "email", "rib", "sigle"]);
  });
});

describe("journal", () => {
  it("liste les champs modifiés et ne garde que les champs autorisés", () => {
    expect(
      champsModifies(
        { nom: "A", rib: "x" },
        { nom: "A ", rib: "y", email: "e" },
      ),
    ).toEqual(["email", "rib"]);
    const n = nettoyerEntreprise({ nom: " A ", pirate: "x" } as never);
    expect(n.nom).toBe("A");
    expect("pirate" in n).toBe(false);
  });
});
