/// <reference types="jest" />
import {
  basculer,
  groupeDe,
  groupesDocuments,
  lieuDocument,
  nbDocuments,
  patchEnvoi,
  titreDocument,
} from "./documents-envoi";

describe("patchEnvoi", () => {
  it("marque envoyé avec la date et efface « à renvoyer »", () => {
    expect(patchEnvoi(true, 1234)).toEqual({
      status: "envoye",
      envoyeLe: 1234,
      aRenvoyer: null,
    });
  });
  it("annuler l'envoi remet le document à envoyer", () => {
    expect(patchEnvoi(false, 1234)).toEqual({
      status: "finalise",
      envoyeLe: null,
    });
  });
});

describe("groupesDocuments", () => {
  it("secrétaires : À envoyer d'abord et ouvert, Envoyés replié", () => {
    const g = groupesDocuments(true);
    expect(g.map((x) => x.id)).toEqual(["a-envoyer", "brouillons", "envoyes"]);
    expect(g.filter((x) => x.ouvert).map((x) => x.id)).toEqual(["a-envoyer"]);
  });
  it("technicien : Brouillons d'abord et ouvert", () => {
    const g = groupesDocuments(false);
    expect(g[0]).toMatchObject({ id: "brouillons", ouvert: true });
    expect(g.filter((x) => x.ouvert)).toHaveLength(1);
  });
});

describe("groupeDe", () => {
  it("range selon l'état", () => {
    expect(groupeDe({ status: "brouillon" })).toBe("brouillons");
    expect(groupeDe({ status: "finalise" })).toBe("a-envoyer");
    expect(groupeDe({ status: "envoye" })).toBe("envoyes");
  });
});

describe("titre et lieu", () => {
  it("locataire, puis résidence et ville", () => {
    const r = {
      locataire: { nom: "Mme Martin" } as never,
      residence: "Les Pins",
      adresse: { ville: "Cannes" },
    };
    expect(titreDocument(r)).toBe("Mme Martin");
    expect(lieuDocument(r)).toBe("Les Pins, Cannes");
  });
  it("sans locataire : la résidence devient le titre, sans la répéter", () => {
    const r = {
      locataire: null,
      residence: "Les Pins",
      adresse: { ville: "Cannes" },
    };
    expect(titreDocument(r)).toBe("Les Pins");
    expect(lieuDocument(r)).toBe("Cannes");
  });
  it("rien : « Sans nom »", () => {
    expect(titreDocument({})).toBe("Sans nom");
    expect(lieuDocument({})).toBe("");
  });
});

describe("basculer / nbDocuments", () => {
  it("ajoute puis retire", () => {
    const a = basculer(new Set(), "x");
    expect([...a]).toEqual(["x"]);
    expect([...basculer(a, "x")]).toEqual([]);
  });
  it("accorde le pluriel", () => {
    expect(nbDocuments(1)).toBe("1 document");
    expect(nbDocuments(3)).toBe("3 documents");
  });
});
