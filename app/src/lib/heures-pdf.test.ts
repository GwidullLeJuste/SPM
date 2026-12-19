import { heuresHtml } from "./heures-pdf";

describe("heuresHtml", () => {
  it("échappe les horaires écrits par le technicien", () => {
    const piege = '07:00"><img src=x onerror=alert(1)>';
    const html = heuresHtml(2026, 12, {
      uid: "u",
      nom: "X",
      etablissement: "SPM",
      semaines: [
        {
          id: "u_2026-12-14",
          uid: "u",
          lundi: "2026-12-14",
          jours: { "2026-12-15": { plages: [{ debut: piege, fin: "15:00" }] } },
          statut: "brouillon",
          createdAt: 0,
          updatedAt: 0,
        },
      ],
      absences: [],
    });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });
});
