/** montreJeton : jamais de nouvelle session pour un jeton dont la session a été coupée (N1). */
const compte: { disabled: boolean; tokensValidAfterTime?: string } = { disabled: false };
const createCustomToken = jest.fn(async () => "jeton-montre");

jest.mock("firebase-admin/auth", () => ({
  getAuth: () => ({ getUser: async () => compte, createCustomToken }),
}));
jest.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({
    doc: () => ({ get: async () => ({ exists: true, get: (k: string) => (k === "displayName" ? "Romain T" : undefined) }) }),
  }),
}));

jest.mock("firebase-functions/v2/https", () => ({
  onCall: (h: unknown) => ({ run: h }),
  HttpsError: class extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { montreJeton } from "./index";

const T = 1_800_000_000; // secondes
const requete = (auth_time: number) =>
  ({ auth: { uid: "u1", token: { role: "ouvrier", auth_time } }, data: {}, rawRequest: {} }) as never;

describe("montreJeton", () => {
  beforeEach(() => createCustomToken.mockClear());

  it("session coupée après la connexion (mot de passe temporaire, rôle changé) : refusé", async () => {
    compte.tokensValidAfterTime = new Date((T + 60) * 1000).toUTCString();
    await expect(montreJeton.run(requete(T))).rejects.toThrow(/Session expirée/);
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("compte désactivé : refusé", async () => {
    compte.tokensValidAfterTime = undefined;
    compte.disabled = true;
    await expect(montreJeton.run(requete(T))).rejects.toThrow();
    compte.disabled = false;
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("session valide : jeton de la montre donné", async () => {
    compte.tokensValidAfterTime = new Date((T - 60) * 1000).toUTCString();
    await expect(montreJeton.run(requete(T))).resolves.toEqual({ jeton: "jeton-montre" });
  });
});
