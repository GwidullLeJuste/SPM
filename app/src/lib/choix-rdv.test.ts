import type { PlanningLien } from "@/types/models";

import {
  chercherLiens,
  grouperParJour,
  sansDate,
  sousTitre,
  suggestionsResidence,
  titreJour,
} from "./choix-rdv";

const lien = (
  id: string,
  libelle: string,
  reference?: string,
  start?: number | null,
): PlanningLien => ({
  type: "bon",
  id,
  libelle,
  ...(reference ? { reference } : {}),
  ...(start !== undefined ? { start } : {}),
});

const liens = [
  lien(
    "a",
    "lun. 14/12 14:30 · BT F01/Y17024 · Résidence Azur Parc",
    "M. Muller Thierry · Résidence Azur Parc",
  ),
  lien("b", "mer. 16/12 08:30 · BT 2026 143893 · Le Clos des Oliviers"),
  lien(
    "c",
    "jeu. 17/12 09:00 · BT F01/Y17251 · Résidence Azur Parc",
    "Mme Bonnet Sylvie · Résidence Azur Parc",
  ),
];
const ids = (l: PlanningLien[]) => l.map((x) => x.id);

test("sans recherche : toutes, dans l'ordre", () => {
  expect(ids(chercherLiens(liens, " "))).toEqual(["a", "b", "c"]);
});

test("par résidence, sans accents ni majuscules", () => {
  expect(ids(chercherLiens(liens, "residence AZUR"))).toEqual(["a", "c"]);
});

test("par locataire, plusieurs mots", () => {
  expect(ids(chercherLiens(liens, "bonnet azur"))).toEqual(["c"]);
});

test("par n° de bon, avec ou sans espaces", () => {
  expect(ids(chercherLiens(liens, "143893"))).toEqual(["b"]);
  expect(ids(chercherLiens(liens, "2026143893"))).toEqual(["b"]);
  expect(ids(chercherLiens(liens, "y17251"))).toEqual(["c"]);
});

test("par date", () => {
  expect(ids(chercherLiens(liens, "16/12"))).toEqual(["b"]);
});

test("suggestions : même résidence que le document", () => {
  expect(ids(suggestionsResidence(liens, "Résidence Azur Parc"))).toEqual([
    "a",
    "c",
  ]);
  expect(suggestionsResidence(liens, undefined)).toEqual([]);
  const beaucoup = Array.from({ length: 8 }, (_, i) =>
    lien(String(i), `BT ${i} · Azur`),
  );
  expect(suggestionsResidence(beaucoup, "azur")).toHaveLength(3);
});

test("sous-titre sans la date", () => {
  expect(sansDate("lun. 14/12 14:30 · BT 1 · R")).toBe("14:30 · BT 1 · R");
  expect(sansDate("Pas encore planifié · BT 2 · R")).toBe(
    "Pas encore planifié · BT 2 · R",
  );
});

test("titres des jours et groupes", () => {
  const now = new Date(2026, 11, 16, 10).getTime();
  const j = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();
  expect(titreJour(j(16), now)).toBe("Aujourd'hui · mer. 16/12");
  expect(titreJour(j(17), now)).toBe("Demain · jeu. 17/12");
  expect(titreJour(j(15), now)).toBe("Hier · mar. 15/12");
  expect(titreJour(j(18), now)).toBe("ven. 18/12");
  const g = grouperParJour(
    [
      lien("1", "x", undefined, j(16, 8)),
      lien("2", "y", undefined, j(16, 14)),
      lien("3", "z", undefined, j(17)),
      lien("4", "w", undefined, null),
    ],
    now,
  );
  expect(g.map((x) => [x.titre, ids(x.liens)])).toEqual([
    ["Aujourd'hui · mer. 16/12", ["1", "2"]],
    ["Demain · jeu. 17/12", ["3"]],
    ["Pas encore planifié", ["4"]],
  ]);
});

test("suggestions : l'intervention déjà choisie d'abord, sans doublon", () => {
  expect(ids(suggestionsResidence(liens, "Azur", liens[2]))).toEqual([
    "c",
    "a",
  ]);
  expect(ids(suggestionsResidence(liens, undefined, liens[1]))).toEqual(["b"]);
});

test("sous-titre sans la résidence déjà dans le titre", () => {
  expect(sousTitre(liens[0], true)).toBe("lun. 14/12 14:30 · BT F01/Y17024");
  expect(sousTitre(liens[0], false)).toBe("14:30 · BT F01/Y17024");
  expect(sousTitre(liens[1], false)).toBe(
    "08:30 · BT 2026 143893 · Le Clos des Oliviers",
  );
});
