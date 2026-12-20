import {
  canEditReport,
  canEditWorkOrder,
  canSeeVersions,
  doitSAjouterAuBon,
} from "./permissions";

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
  const duBon = { ...r, workOrderId: "w1", status: "brouillon" as const };
  expect(
    canEditReport("ouvrier", "c", duBon, { id: "w1", assignedTo: ["a", "c"] }),
  ).toBe(true);
  // Validé ou signé : plus pour le collègue seulement prévu sur le bon (F5/F6)
  const bonC = { id: "w1", assignedTo: ["a", "c"] };
  expect(canEditReport("ouvrier", "c", { ...duBon, status: "finalise" }, bonC)).toBe(false);
  expect(
    canEditReport("ouvrier", "c", { ...duBon, signature: { nom: "L", role: "locataire", image: "x", signedAt: 1 } } as never, bonC),
  ).toBe(false);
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
  expect(canSeeVersions("ouvrier")).toBe(false);
  expect(canSeeVersions("secretaire")).toBe(true);
});

describe("doitSAjouterAuBon (N6)", () => {
  const bon = { assignedTo: ["T2"], createdBy: "B" };
  it("technicien pas prévu ni auteur du bon : s'ajoute avant le document", () => {
    expect(doitSAjouterAuBon("ouvrier", "T1", bon)).toBe(true);
  });
  it("déjà prévu, auteur du bon ou bureau : rien à faire", () => {
    expect(doitSAjouterAuBon("ouvrier", "T2", bon)).toBe(false);
    expect(doitSAjouterAuBon("ouvrier", "B", bon)).toBe(false);
    expect(doitSAjouterAuBon("secretaire", "S", bon)).toBe(false);
    expect(doitSAjouterAuBon("admin", "A", bon)).toBe(false);
  });
});
