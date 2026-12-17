import {
  DELAI_VERIFICATION,
  MESSAGE_COMPTE_DESACTIVE,
  MESSAGE_ERREUR,
  MESSAGE_FIN_SESSION,
  codeErreur,
  genreErreur,
  messageAuth,
  signalerErreur,
  surAccesRefuse,
} from "@/lib/session";

describe("messageAuth", () => {
  it("ne révèle pas si le compte existe", () => {
    expect(messageAuth("auth/user-not-found")).toBe(
      messageAuth("auth/wrong-password"),
    );
    expect(messageAuth("auth/invalid-credential")).toBe(
      "E-mail ou mot de passe incorrect.",
    );
  });
  it("donne un message clair pour chaque cas", () => {
    expect(messageAuth("auth/user-disabled")).toBe(MESSAGE_COMPTE_DESACTIVE);
    expect(messageAuth("auth/too-many-requests")).toMatch(/Trop de tentatives/);
    expect(messageAuth("auth/network-request-failed")).toMatch(/connexion/);
    expect(messageAuth("auth/user-token-expired")).toBe(MESSAGE_FIN_SESSION);
  });
  it("jamais de code brut", () => {
    expect(messageAuth("auth/quelque-chose")).toBe(MESSAGE_ERREUR);
    expect(messageAuth("")).toBe(MESSAGE_ERREUR);
  });
});

describe("genreErreur / codeErreur", () => {
  it("classe les erreurs", () => {
    expect(genreErreur("auth/network-request-failed")).toBe("reseau");
    expect(genreErreur("unavailable")).toBe("reseau");
    expect(genreErreur("auth/user-token-expired")).toBe("session");
    expect(genreErreur("auth/user-disabled")).toBe("session");
    expect(genreErreur("permission-denied")).toBe("autre");
  });
  it("lit le code", () => {
    expect(codeErreur({ code: "permission-denied" })).toBe("permission-denied");
    expect(codeErreur(new Error("x"))).toBe("");
    expect(codeErreur(null)).toBe("");
  });
});

describe("signalerErreur", () => {
  it("relance la vérification sur un accès refusé, une fois par minute", () => {
    const verif = jest.fn();
    const off = surAccesRefuse(verif);
    const refus = { code: "permission-denied" };
    expect(signalerErreur({ code: "unavailable" }, 0)).toBe(false);
    expect(signalerErreur(refus, 1000)).toBe(true);
    expect(signalerErreur(refus, 2000)).toBe(false);
    expect(signalerErreur(refus, 1000 + DELAI_VERIFICATION)).toBe(true);
    expect(verif).toHaveBeenCalledTimes(2);
    off();
    expect(signalerErreur(refus, 10 * DELAI_VERIFICATION)).toBe(false);
    expect(verif).toHaveBeenCalledTimes(2);
  });
  it("accepte le code préfixé firestore/", () => {
    const verif = jest.fn();
    const off = surAccesRefuse(verif);
    expect(signalerErreur({ code: "firestore/permission-denied" }, 5)).toBe(
      true,
    );
    off();
  });
});
