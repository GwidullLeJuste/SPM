import { grouper } from "./grouper";

it("regroupe en gardant l’ordre des éléments", () => {
  const g = grouper([3, 1, 4, 1, 5, 9, 2, 6], (n) =>
    n % 2
      ? { key: "i", label: "Impairs", ordre: 1 }
      : { key: "p", label: "Pairs", ordre: 0 },
  );
  expect(g).toEqual([
    { key: "p", label: "Pairs", items: [4, 2, 6] },
    { key: "i", label: "Impairs", items: [3, 1, 1, 5, 9] },
  ]);
});
