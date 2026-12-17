import {
  appelAvecDelai,
  ErreurReseau,
  MESSAGE_DELAI,
  MESSAGE_HORS_LIGNE,
} from "./appel-serveur";

describe("appelAvecDelai", () => {
  afterEach(() => jest.useRealTimers());

  it("rend la réponse du serveur", async () => {
    await expect(
      appelAvecDelai(() => Promise.resolve(42), { enLigne: () => true }),
    ).resolves.toBe(42);
  });

  it("sans réseau : refuse tout de suite sans appeler le serveur", async () => {
    const appel = jest.fn(() => Promise.resolve(1));
    await expect(
      appelAvecDelai(appel, { enLigne: () => false }),
    ).rejects.toMatchObject({ code: "hors-ligne", message: MESSAGE_HORS_LIGNE });
    expect(appel).not.toHaveBeenCalled();
  });

  it("serveur muet : abandonne après le délai", async () => {
    jest.useFakeTimers();
    const p = appelAvecDelai(() => new Promise<number>(() => undefined), {
      enLigne: () => true,
      delaiMs: 15_000,
    });
    const verif = expect(p).rejects.toMatchObject({
      code: "deadline-exceeded",
      message: MESSAGE_DELAI,
    });
    jest.advanceTimersByTime(15_000);
    await verif;
  });

  it("transmet l'erreur du serveur telle quelle", async () => {
    const err = Object.assign(new Error("refusé"), {
      code: "functions/permission-denied",
    });
    await expect(
      appelAvecDelai(() => Promise.reject(err), { enLigne: () => true }),
    ).rejects.toBe(err);
  });

  it("ne laisse pas de minuteur après une réponse", async () => {
    jest.useFakeTimers();
    await appelAvecDelai(() => Promise.resolve("ok"), { enLigne: () => true });
    expect(jest.getTimerCount()).toBe(0);
  });

  it("ErreurReseau est une Error", () => {
    expect(new ErreurReseau("hors-ligne", "x")).toBeInstanceOf(Error);
  });
});
