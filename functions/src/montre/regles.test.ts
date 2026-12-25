import { aLHeureDeNice, fenetre, roleEffectif, sessionCoupee, voitGopro, dejaFait, montreComplete } from "./regles";
import { MONTRE_VIDE } from "../partage/montre";

describe("montre : règles serveur", () => {
  it("rôle effectif", () => {
    expect(roleEffectif({ role: "ouvrier" })).toBe("ouvrier");
    expect(roleEffectif({ role: "ouvrier", droitsSecretaire: true })).toBe(
      "secretaire",
    );
    expect(roleEffectif({ role: "admin" })).toBe("admin");
    expect(roleEffectif({})).toBeNull();
    expect(roleEffectif({ role: "autre" })).toBeNull();
  });

  it("fenêtre : minuit heure de Nice, sur 8 jours", () => {
    // 14 décembre 2026 à 10:45 à Nice = 09:45 UTC
    const now = Date.UTC(2026, 11, 14, 9, 45, 12);
    const { debut, fin } = fenetre(now);
    expect(debut).toBe(Date.UTC(2026, 11, 13, 23, 0, 0));
    expect(fin - debut).toBe(8 * 86_400_000);
  });

  it("heures affichées à l'heure de Nice", () => {
    const d = aLHeureDeNice({
      ...MONTRE_VIDE,
      rdvs: [{ debut: Date.UTC(2026, 6, 1, 12, 30) } as never],
    });
    expect(d.rdvs[0].heure).toBe("14:30");
  });
});

it("onglet GoPro : le compte de Ludwig seul, pas les autres patrons", () => {
  expect(voitGopro({ role: "admin", voitPlantages: true })).toBe(true);
  expect(voitGopro({ role: "admin" })).toBe(false);
  expect(voitGopro({ voitPlantages: "true" })).toBe(false);
  expect(voitGopro(undefined)).toBe(false);
});

describe("sessionCoupee", () => {
  const coupe = "Sat, 19 Dec 2026 20:00:00 GMT"; // tokensValidAfterTime
  const t = Date.parse(coupe) / 1000;
  it("refuse une session ouverte avant la coupure", () => {
    expect(sessionCoupee({ auth_time: t - 60 }, coupe)).toBe(true);
  });
  it("accepte une session ouverte après la coupure ou sans coupure", () => {
    expect(sessionCoupee({ auth_time: t + 60 }, coupe)).toBe(false);
    expect(sessionCoupee({ auth_time: t }, coupe)).toBe(false);
    expect(sessionCoupee({ auth_time: t - 60 }, undefined)).toBe(false);
  });
  it("refuse un jeton sans date de connexion lisible", () => {
    expect(sessionCoupee({}, coupe)).toBe(true);
  });
});

describe("option Apple Watch", () => {
  it("seulement si le compte a l'option, ou Ludwig", () => {
    expect(montreComplete({}, undefined)).toBe(false);
    expect(montreComplete({}, "true")).toBe(false);
    expect(montreComplete({}, true)).toBe(true);
    expect(montreComplete({ voitPlantages: true }, undefined)).toBe(true);
  });
});

it("action renvoyée après une réponse perdue : reconnue seulement pour la même personne", () => {
  expect(dejaFait({ type: "commencer" }, "u1", { status: "en_cours", updatedBy: "u1" })).toBe(true);
  expect(dejaFait({ type: "commencer" }, "u1", { status: "en_cours", updatedBy: "u2" })).toBe(false);
  expect(dejaFait({ type: "commencer" }, "u1", { status: "termine", updatedBy: "u1" })).toBe(false);
  expect(dejaFait({ type: "terminer" }, "u1", { status: "termine", updatedBy: "u1" })).toBe(true);
  expect(dejaFait({ type: "recuperer" }, "u1", { statut: "recuperee", detenteur: "u1", updatedBy: "u1" })).toBe(true);
  expect(dejaFait({ type: "recuperer" }, "u1", { statut: "a_recuperer", detenteur: "u1", updatedBy: "u1" })).toBe(false);
  expect(dejaFait({ type: "recuperer" }, "u1", { statut: "recuperee", detenteur: "u2", updatedBy: "u1" })).toBe(false);
});
