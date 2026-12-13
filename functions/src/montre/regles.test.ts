import { aLHeureDeNice, fenetre, roleEffectif } from "./regles";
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
