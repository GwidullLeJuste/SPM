import { cheminDecompte, exercicesTouches } from "./chemins";


it("exercices touchés par une période", () => {
  const now = Date.UTC(2026, 11, 20);
  expect(exercicesTouches("2026-12-14", "2026-12-20", now)).toEqual([2026]);
  expect(exercicesTouches("2027-09-27", "2027-10-03", now)).toEqual([2026, 2027]);
  expect(cheminDecompte("u", 2026)).toBe("heures/u/decompte-2026-2027.xlsx");
});

it("ignore les années absurdes (absence sur des siècles, lundi en l'an 50)", () => {
  const now = Date.UTC(2026, 11, 20);
  expect(exercicesTouches("0050-01-01", "0050-01-07", now)).toEqual([]);
  expect(exercicesTouches("2000-01-01", "9999-12-31", now)).toEqual([2023, 2024, 2025, 2026, 2027]);
  expect(exercicesTouches("2026-12-14", "2026-12-20", now)).toEqual([2026]);
});
