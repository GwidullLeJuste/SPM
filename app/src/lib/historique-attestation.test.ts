import {
  ancienneAGarder,
  devientAuteur,
  suiteValidation,
} from "./historique-attestation";

const a = { type: "attestation" as const, authorId: "ludwig" };
const par = (uid: string) => ({ uid, nom: uid, le: 9, nouvelle: "v9" });
const validee = {
  valideLe: 1,
  ...a,
  contenuPar: "ludwig",
  versionValidee: "v1",
};

describe("historique des attestations", () => {
  it("la même personne corrige : rien n'est gardé, sa version est remplacée", () => {
    expect(ancienneAGarder(validee, "ludwig")).toBe(false);
    expect(devientAuteur(validee, "ludwig")).toEqual({});
    const suite = suiteValidation(validee, par("ludwig"));
    expect(suite).toEqual({ contenuPar: "ludwig", versionValidee: "v1" });
  });

  it("marquée envoyée par la secrétaire : toujours la même personne", () => {
    const envoyee = { ...validee, updatedBy: "justine" };
    expect(ancienneAGarder(envoyee, "ludwig")).toBe(false);
    expect(
      suiteValidation({ ...envoyee, envoyeLe: 5 }, par("ludwig")),
    ).toMatchObject({ versionValidee: "v1", aRenvoyer: { envoyeLe: 5 } });
  });

  it("une autre personne modifie : l'ancienne reste, nouvelle version", () => {
    expect(ancienneAGarder(validee, "justine")).toBe(true);
    expect(suiteValidation(validee, par("justine"))).toMatchObject({
      contenuPar: "justine",
      versionValidee: "v9",
      revision: { n: 2 },
    });
    const apres = { ...validee, ...devientAuteur(validee, "justine") };
    expect(apres).toMatchObject({
      contenuPar: "justine",
      versionValidee: null,
    });
    // Le premier la reprend : la version de l'autre reste aussi, la sienne n'est pas réécrite
    expect(ancienneAGarder(apres, "ludwig")).toBe(true);
    const reprise = { ...apres, ...devientAuteur(apres, "ludwig") };
    expect(suiteValidation(reprise, par("ludwig"))).toMatchObject({
      versionValidee: "v9",
      revision: { n: 2 },
    });
  });

  it("devis : tout est gardé, comme avant", () => {
    const d = { ...validee, type: "devis" as const };
    expect(ancienneAGarder(d, "ludwig")).toBe(true);
    expect(devientAuteur(d, "justine")).toEqual({});
    expect(suiteValidation(d, par("ludwig"))).toEqual({
      revision: { n: 2, le: 9, parNom: "ludwig" },
    });
  });

  it("première validation, puis le même envoi rejoué : pas de deuxième numéro", () => {
    const premiere = suiteValidation(a, par("ludwig"));
    expect(premiere).toEqual({ contenuPar: "ludwig", versionValidee: "v9" });
    const apres = { ...a, valideLe: 9, ...premiere };
    expect(suiteValidation(apres, par("ludwig"))).toEqual(premiere);
  });
});
