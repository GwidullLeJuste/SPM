import type { PlanningLien } from "@/types/models";

import { chercherLiens, MAX_RESULTATS_RDV } from "./choix-rdv";

const lien = (id: string, libelle: string, reference?: string): PlanningLien => ({
  type: "bon",
  id,
  libelle,
  ...(reference ? { reference } : {}),
});

const liens = [
  lien("a", "lun. 14/12 14:30 · BT F01/Y17024 · Résidence Azur Parc", "M. Muller Thierry · Résidence Azur Parc"),
  lien("b", "mer. 16/12 08:30 · BT 2026 143893 · Le Clos des Oliviers"),
  lien("c", "jeu. 17/12 09:00 · BT F01/Y17251 · Résidence Azur Parc", "Mme Bonnet Sylvie · Résidence Azur Parc"),
];

test("sans recherche : les premières, dans l'ordre", () => {
  expect(chercherLiens(liens, "").resultats.map((l) => l.id)).toEqual(["a", "b", "c"]);
});

test("par résidence, sans accents ni majuscules", () => {
  expect(chercherLiens(liens, "azur").resultats.map((l) => l.id)).toEqual(["a", "c"]);
  expect(chercherLiens(liens, "residence AZUR").total).toBe(2);
});

test("par locataire, plusieurs mots", () => {
  expect(chercherLiens(liens, "bonnet azur").resultats.map((l) => l.id)).toEqual(["c"]);
});

test("par n° de bon, avec ou sans espaces", () => {
  expect(chercherLiens(liens, "143893").resultats.map((l) => l.id)).toEqual(["b"]);
  expect(chercherLiens(liens, "2026143893").resultats.map((l) => l.id)).toEqual(["b"]);
  expect(chercherLiens(liens, "y17251").resultats.map((l) => l.id)).toEqual(["c"]);
});

test("par date", () => {
  expect(chercherLiens(liens, "16/12").resultats.map((l) => l.id)).toEqual(["b"]);
});

test("limite le nombre de lignes et donne le total", () => {
  const beaucoup = Array.from({ length: 20 }, (_, i) => lien(String(i), `BT ${i} · Azur`));
  const r = chercherLiens(beaucoup, "azur");
  expect(r.resultats).toHaveLength(MAX_RESULTATS_RDV);
  expect(r.total).toBe(20);
});
