import { canEditReport, canEditWorkOrder, canSeeVersions } from "./permissions";

it("patron et secrétaire modifient tout, l’ouvrier seulement ce qu’il a créé", () => {
  const r = {
    authorId: "a",
    intervenant: { uid: "b", nom: "B", image: null, signedAt: null },
  };
  expect(canEditReport("admin", "x", r)).toBe(true);
  expect(canEditReport("secretaire", "x", r)).toBe(true);
  expect(canEditReport("ouvrier", "a", r)).toBe(true);
  expect(canEditReport("ouvrier", "b", r)).toBe(true);
  expect(canEditReport("ouvrier", "c", r)).toBe(false);
  expect(canEditWorkOrder("ouvrier", "c", { createdBy: "a" })).toBe(false);
  expect(canEditWorkOrder("secretaire", "c", { createdBy: "a" })).toBe(true);
  expect(canSeeVersions("ouvrier")).toBe(false);
  expect(canSeeVersions("secretaire")).toBe(true);
});
