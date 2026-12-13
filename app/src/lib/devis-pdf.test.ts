import { devisFileName, devisGroupes, devisHtml } from "./devis-pdf";
import type { Report } from "@/types/models";

const r: Report = {
  id: "d1",
  type: "devis",
  workOrderId: null,
  numeroBon: "F01/X1",
  bailleur: "Bailleur Test",
  residence: "Les Pins Été",
  adresse: { rue: "1 rue des Essais", codePostal: "06000", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: { nom: "Martin Paul", telephone: "0600000001" },
  objet: "Révision volet",
  dateIntervention: "2026-11-16",
  constat: "Tablier cassé\nTreuil HS",
  travauxRealises: "",
  tauxTVA: 10,
  totalHT: 0,
  totalTTC: 0,
  photoPaths: [],
  status: "brouillon",
  authorId: "u",
  createdAt: 0,
  updatedAt: 0,
  logement: "Appartement n° 012345, porte 3",
  postes: [{ titre: "Volet cuisine", description: "Remplacement du tablier" }],
  lignes: [
    {
      code: "A1",
      designation: "Tablier",
      quantite: 2,
      unite: "m2",
      prixUnitaireHT: 220,
      poste: 0,
    },
    {
      code: "A2",
      designation: "Treuil",
      quantite: 1,
      prixUnitaireHT: 160,
      poste: 0,
    },
    { code: "A3", designation: "Lame", quantite: 2, prixUnitaireHT: 22 },
  ],
};

it("nomme le devis comme les devis SPM", () => {
  expect(devisFileName(r)).toBe("Devis_Les_Pins_Ete_Logt_012345_Martin_Paul");
});

it("regroupe les lignes par poste et totalise", () => {
  const g = devisGroupes(r);
  expect(g.map((x) => x.lignes.length)).toEqual([2, 1]);
  const html = devisHtml(r, { etabliPar: "Marc Test" });
  expect(html).toContain("<b>Volet cuisine</b>");
  expect(html).toContain("Établi par : Marc Test");
  expect(html).toContain("• Treuil HS");
  expect(html).toContain('class="bande"');
  expect(html).toMatch(/Total H.T.<\/td><td class="n">644,00/);
});

it("version technicien : ni prix, ni totaux, ni RIB", () => {
  const html = devisHtml(r, { sansPrix: true });
  expect(html).toContain("<b>Volet cuisine</b>");
  expect(html).toContain("Lame");
  expect(html).not.toContain("€");
  expect(html).not.toContain("PU HT");
  expect(html).not.toContain("Total H.T.");
  expect(html).not.toMatch(/IBAN/i);
});
