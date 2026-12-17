/** services/plantages.ts : envoi par la file, limites, jamais d'erreur. */
const ecrireDoc = jest.fn(async (_o: unknown) => undefined);
const user: { uid: string; displayName: string | null } | null = {
  uid: "U1",
  displayName: "Tech",
};
const firebase: { auth: { currentUser: typeof user | null }; db: object } = { auth: { currentUser: user }, db: {} };
jest.mock("firebase/firestore", () => ({}));
jest.mock("@/services/file-envoi", () => ({
  ecrireDoc: (o: unknown) => ecrireDoc(o),
}));
jest.mock("@/services/firebase", () => firebase);
jest.mock("@/lib/contexte-appareil", () => ({
  contexteAppareil: () => ({
    plateforme: "ios 18",
    appareil: "iPhone",
    version: "1.0.0",
  }),
}));
jest.mock("@/lib/hors-ligne/stockage", () => ({
  lire: async () => undefined,
  ecrire: async () => undefined,
}));

// eslint-disable-next-line import/first -- après les jest.mock (dépendances remplacées)
import { noterEcran, signalerPlantage } from "@/services/plantages";

beforeEach(() => ecrireDoc.mockClear());

it("envoie un plantage complet par la file, puis pas deux fois le même", async () => {
  noterEcran("/bons/bt-lp-77");
  const e = new Error("boum");
  await signalerPlantage(e, "ecran");
  expect(ecrireDoc).toHaveBeenCalledTimes(1);
  const o = ecrireDoc.mock.calls[0][0] as {
    type: string;
    chemin: string;
    data: Record<string, unknown>;
  };
  expect(o.type).toBe("set");
  expect(o.chemin).toMatch(/^plantages\/plantage-[a-z0-9]+$/);
  expect(Object.keys(o.data).sort()).toEqual(
    [
      "auteurNom",
      "auteurUid",
      "contexte",
      "createdAt",
      "plantage",
      "statut",
      "texte",
    ].sort(),
  );
  expect(o.data).toMatchObject({
    auteurUid: "U1",
    statut: "nouveau",
    texte: "Error: boum",
  });
  expect((o.data.plantage as { ecran: string }).ecran).toBe("/bons/:id");
  await signalerPlantage(e, "global");
  expect(ecrireDoc).toHaveBeenCalledTimes(1);
});

it("ne lance jamais d'erreur (file en panne, pas connecté)", async () => {
  ecrireDoc.mockRejectedValueOnce(new Error("plein"));
  await expect(
    signalerPlantage(new Error("autre"), "global"),
  ).resolves.toBeUndefined();
  firebase.auth.currentUser = null;
  await expect(
    signalerPlantage(new Error("encore"), "global"),
  ).resolves.toBeUndefined();
  expect(ecrireDoc).toHaveBeenCalledTimes(1);
  firebase.auth.currentUser = user;
});
