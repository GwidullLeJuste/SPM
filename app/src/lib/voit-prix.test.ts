const mockSession = { uid: "S", role: "secretaire" };
const mockAuth = { currentUser: { uid: "S", getIdTokenResult: jest.fn() } };
jest.mock("firebase/firestore", () => ({}));
jest.mock("@/services/firebase", () => ({ auth: mockAuth, db: {} }));
jest.mock("@/lib/hors-ligne/stockage", () => ({ lire: async () => mockSession }));

// eslint-disable-next-line import/first
import { voitPrix } from "@/services/prix";

it("sans réseau, jeton trop vieux : le rôle gardé sert, les listes s'ouvrent quand même", async () => {
  mockAuth.currentUser.getIdTokenResult.mockRejectedValue({ code: "auth/network-request-failed" });
  expect(await voitPrix()).toBe(true);
  mockAuth.currentUser.uid = "autre";
  await expect(voitPrix()).rejects.toBeDefined();
  mockAuth.currentUser.getIdTokenResult.mockResolvedValue({ claims: { role: "ouvrier" } });
  expect(await voitPrix()).toBe(false);
});
