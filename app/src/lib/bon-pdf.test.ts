import type { WorkOrder } from "@/types/models";

import { bonFileName, bonHtml } from "./bon-pdf";

const wo: WorkOrder = {
  id: "w1",
  numeroBon: "OS-26-000123",
  bailleur: "Bailleur Test",
  residence: "Les Pins",
  adresse: { rue: "1 rue des Essais", codePostal: "06000", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: { nom: "Dupont Test", telephone: "0600000001" },
  contactSurPlace: {
    nom: "Martin Essai",
    role: "Gestionnaire",
    telephone: "0600000002",
  },
  objet: "Serrure <bloquée>",
  dateEmission: "2026-12-01",
  delaiJours: 10,
  dateEcheance: "2026-12-11",
  status: "a_planifier",
  assignedTo: [],
  rdv: null,
  notes: "Code 1234",
  createdBy: "x",
  createdAt: 0,
  updatedAt: 0,
};

describe("bonHtml", () => {
  it("reprend le style SPM et les infos du bon", () => {
    const html = bonHtml(wo, { noms: ["Romain"] });
    expect(html).toContain('class="bande"');
    expect(html).toContain("BON DE TRAVAUX");
    expect(html).toContain("OS-26-000123");
    expect(html).toContain("Dupont Test");
    expect(html).toContain("Martin Essai");
    expect(html).toContain("Serrure &lt;bloquée&gt;");
    expect(html).toContain("À planifier");
    expect(html).toContain("Romain");
    expect(html).toContain("Code 1234");
  });
  it("titre URGENCE pour une urgence", () => {
    expect(bonHtml({ ...wo, urgence: true })).toContain("URGENCE");
  });
  it("nom de fichier", () => {
    expect(bonFileName(wo)).toBe("BT_OS_26_000123_Les_Pins");
    expect(
      bonFileName({ numeroBon: "BT 2026 127008", residence: "Le Clos" }),
    ).toBe("BT_2026_127008_Le_Clos");
  });
});
