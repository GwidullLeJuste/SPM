import { cheminDecompte, exercicesTouches } from "./chemins";


it("exercices touchés par une période", () => {
  expect(exercicesTouches("2026-12-14", "2026-12-20")).toEqual([2026]);
  expect(exercicesTouches("2027-09-27", "2027-10-03")).toEqual([2026, 2027]);
  expect(cheminDecompte("u", 2026)).toBe("heures/u/decompte-2026-2027.xlsx");
});
