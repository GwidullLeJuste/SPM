import type { WorkOrder } from "@/types/models";

import { groupBons } from "./bonPicker";

const wo = (
  id: string,
  ville: string,
  residence: string,
  status: WorkOrder["status"],
  extra: Partial<WorkOrder> = {},
): WorkOrder =>
  ({
    id,
    numeroBon: `2026 ${id}`,
    bailleur: "Erilia",
    residence,
    adresse: { rue: "", ville },
    lieuType: "logement_occupe",
    locataire: { nom: `M. ${id}` },
    objet: "Serrure",
    dateEmission: "2026-12-01",
    delaiJours: 15,
    dateEcheance: "2026-12-16",
    status,
    assignedTo: [],
    rdv: null,
    createdBy: "x",
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  }) as WorkOrder;

const bons = [
  wo("1", "Nice", "Les Pins", "a_planifier"),
  wo("2", "Cannes", "Le Port", "a_planifier", { dateEcheance: "2026-12-20" }),
  wo("3", "Cannes", "Azur", "planifie", { rdv: { start: 1, end: 2 } }),
  wo("4", "Cannes", "Le Port", "devis_a_faire", { dateEcheance: "2026-12-10" }),
  wo("5", "Nice", "Les Pins", "termine"),
  wo("6", "Antibes", "Mer", "annule"),
];

describe("groupBons", () => {
  it("trie par secteur puis résidence puis échéance, sans les bons faits", () => {
    const g = groupBons(bons);
    expect(g.map((s) => [s.ville, s.count])).toEqual([
      ["Cannes", 3],
      ["Nice", 1],
    ]);
    expect(g[0].residences.map((r) => r.residence)).toEqual([
      "Azur",
      "Le Port",
    ]);
    expect(g[0].residences[1].bons.map((b) => b.id)).toEqual(["4", "2"]);
  });

  it("filtre sans rendez-vous et recherche", () => {
    expect(
      groupBons(bons, { sansRdv: true }).flatMap((s) =>
        s.residences.flatMap((r) => r.bons.map((b) => b.id)),
      ),
    ).toEqual(["4", "2", "1"]);
    expect(groupBons(bons, { q: "pins nice" }).map((s) => s.ville)).toEqual([
      "Nice",
    ]);
  });
});
