import { consignes, decouperAdresse, texteAFaire } from "./carte-intervention";

test("adresse : la voie et les précisions (bâtiment, appartement)", () => {
  expect(
    decouperAdresse("4 rue des Glycines, Bât 2, Esc 03, RDC, Apt 9"),
  ).toEqual({
    voie: "4 rue des Glycines",
    precisions: "Bât 2 · Esc 03 · RDC · Apt 9",
  });
  expect(decouperAdresse("12 av. X")).toEqual({
    voie: "12 av. X",
    precisions: "",
  });
  expect(decouperAdresse(undefined)).toEqual({ voie: "", precisions: "" });
});

test("à faire : l'objet complet, espaces réduits", () => {
  expect(texteAFaire("Volet  à refixer.\nMerci de prévenir.")).toBe(
    "Volet à refixer. Merci de prévenir.",
  );
});

test("consignes : notes du bon puis d'accès, sans vide ni doublon", () => {
  expect(
    consignes(" Chien dans le logement. ", [
      "Gardien jusqu'à 12 h",
      "chien dans le logement.",
    ]),
  ).toEqual(["Chien dans le logement.", "Gardien jusqu'à 12 h"]);
  expect(consignes(undefined, [])).toEqual([]);
});
