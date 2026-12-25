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
  onCall: (...a: unknown[]) => ({ run: a[a.length - 1] }),
  HttpsError: class extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { montreJeton, montreRecherche } from "./index";

const T = 1_800_000_000; // secondes
const requete = (auth_time: number, provider = "password") =>
  ({ auth: { uid: "u1", token: { role: "ouvrier", auth_time, firebase: { sign_in_provider: provider } } }, data: {}, rawRequest: {} }) as never;

describe("montreJeton", () => {
  beforeEach(() => createCustomToken.mockClear());
  beforeAll(() => void jest.useFakeTimers({ now: (T + 60) * 1000 }));
  afterAll(() => void jest.useRealTimers());

  it("session ouverte depuis plus de 5 minutes : mot de passe à retaper", async () => {
    compte.tokensValidAfterTime = undefined;
    await expect(montreJeton.run(requete(T - 300))).rejects.toThrow(/mot de passe/);
    expect(createCustomToken).not.toHaveBeenCalled();
  });

  it("session de montre : ne peut pas en ouvrir une autre", async () => {
    await expect(montreJeton.run(requete(T, "custom"))).rejects.toThrow(/mot de passe/);
    expect(createCustomToken).not.toHaveBeenCalled();
  });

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

it("montreRecherche : refusée sans l'option « Apple Watch », sans déconnecter la montre", async () => {
  compte.tokensValidAfterTime = undefined;
  const req = { ...(requete(T) as object), data: { q: "durand" } } as never;
  await expect(montreRecherche.run(req)).rejects.toMatchObject({ code: "failed-precondition" });
});
