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
  // Collègue prévu sur le bon du document
  const duBon = { ...r, workOrderId: "w1" };
  expect(
    canEditReport("ouvrier", "c", duBon, { id: "w1", assignedTo: ["a", "c"] }),
  ).toBe(true);
  expect(
    canEditReport("ouvrier", "c", duBon, { id: "w1", assignedTo: ["a"] }),
  ).toBe(false);
  expect(
    canEditReport("ouvrier", "c", duBon, { id: "w2", assignedTo: ["c"] }),
  ).toBe(false);
  expect(
    canEditReport("ouvrier", "c", r, { id: "w1", assignedTo: ["c"] }),
  ).toBe(false);
  expect(canEditWorkOrder("ouvrier", "c", { createdBy: "a" })).toBe(false);
  expect(canEditWorkOrder("secretaire", "c", { createdBy: "a" })).toBe(true);
  // Historique : bureau, et le technicien qui a fait le document seulement
  expect(canSeeVersions("ouvrier", "c", { authorId: "a" })).toBe(false);
  expect(canSeeVersions("ouvrier", "c", { authorId: "c" })).toBe(true);
  expect(
    canSeeVersions("ouvrier", "c", {
      authorId: "a",
      intervenant: { uid: "c", nom: "C", image: "", signedAt: 0 },
    }),
  ).toBe(true);
  expect(canSeeVersions("ouvrier", null, { authorId: "c" })).toBe(false);
  expect(canSeeVersions("secretaire", "s", { authorId: "a" })).toBe(true);
});
