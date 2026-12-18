import {
  aPasserRecuperee,
  attestationFaite,
  auteurAutorise,
  recuperePar,
} from "./posee";

const att = (o: Record<string, unknown> = {}) => ({
  type: "attestation",
  status: "finalise",
  workOrderId: "w1",
  valideLe: 500,
  updatedAt: 600,
  authorId: "auteur",
  ...o,
});

describe("matériel posé quand l'attestation est faite", () => {
  it("attestation qui devient faite", () => {
    expect(attestationFaite(att({ status: "brouillon" }), att(), 1000)).toEqual(
      {
        bon: "w1",
        t: 500,
        auteur: "auteur",
        intervenant: null,
      },
    );
    expect(
      attestationFaite(undefined, att({ intervenant: { uid: "tech" } }), 1000)
        ?.intervenant,
    ).toBe("tech");
    // Date dans le futur : ramenée à maintenant
    expect(attestationFaite(undefined, att({ valideLe: 9e12 }), 1000)?.t).toBe(
      1000,
    );
  });
  it("rien si déjà faite, brouillon, devis ou supprimée", () => {
    expect(attestationFaite(att(), att({ updatedAt: 900 }), 1000)).toBeNull();
    expect(
      attestationFaite(undefined, att({ status: "brouillon" }), 1000),
    ).toBeNull();
    expect(
      attestationFaite(undefined, att({ type: "devis" }), 1000),
    ).toBeNull();
    expect(attestationFaite(att(), undefined, 1000)).toBeNull();
  });
  it("seulement « à récupérer », demandée avant", () => {
    expect(
      aPasserRecuperee({ statut: "a_recuperer", createdAt: 100 }, 500),
    ).toBe(true);
    expect(
      aPasserRecuperee({ statut: "a_recuperer", createdAt: 900 }, 500),
    ).toBe(false);
    expect(aPasserRecuperee({ statut: "commandee", createdAt: 100 }, 500)).toBe(
      false,
    );
    expect(aPasserRecuperee({ statut: "recuperee", createdAt: 100 }, 500)).toBe(
      false,
    );
  });
  it("seulement le bureau ou un technicien prévu sur le rendez-vous", () => {
    const tech = { role: "ouvrier" };
    expect(auteurAutorise("t1", tech, ["t1"])).toBe(true);
    expect(auteurAutorise("t2", tech, ["t1"])).toBe(false);
    expect(auteurAutorise("s", { role: "secretaire" }, [])).toBe(true);
    expect(
      auteurAutorise("t2", { role: "ouvrier", droitsSecretaire: true }, []),
    ).toBe(true);
    expect(auteurAutorise("p", { role: "admin", active: false }, [])).toBe(
      false,
    );
    expect(auteurAutorise("x", undefined, ["x"])).toBe(false);
  });
  it("récupéré par l'intervenant seulement s'il est du rendez-vous", () => {
    expect(recuperePar("t1", "t2", ["t1", "t2"])).toBe("t2");
    expect(recuperePar("t1", "autre", ["t1"])).toBe("t1");
    expect(recuperePar("t1", null, ["t1"])).toBe("t1");
  });
});
