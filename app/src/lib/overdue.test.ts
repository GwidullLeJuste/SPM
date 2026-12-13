/// <reference types="jest" />
import type { WorkOrder, WorkOrderStatus } from "@/types/models";

import {
  dueSoon,
  groupByCity,
  groupOverdueByCity,
  normalizeVille,
} from "./overdue";

let n = 0;
function wo(
  ville: string,
  dateEcheance: string | null,
  status: WorkOrderStatus = "a_planifier",
): WorkOrder {
  n++;
  return {
    id: `id${n}`,
    numeroBon: `BT${String(n).padStart(3, "0")}`,
    bailleur: "Erilia",
    residence: "Les Pins",
    adresse: { rue: "1 rue A", ville },
    lieuType: "logement_occupe",
    locataire: { nom: "Dupont" },
    objet: "Fuite",
    dateEmission: "2026-11-01",
    delaiJours: null,
    dateEcheance,
    status,
    assignedTo: [],
    rdv: null,
    createdBy: "u",
    createdAt: 0,
    updatedAt: 0,
  };
}

const today = "2026-12-12";

describe("normalizeVille", () => {
  it("ignore casse, accents, espaces et tirets", () => {
    expect(normalizeVille("  Saint-Laurent-du-Var ")).toBe(
      "saint laurent du var",
    );
    expect(normalizeVille("SAINT LAURENT  DU VAR")).toBe(
      "saint laurent du var",
    );
    expect(normalizeVille("Vallauris")).toBe(normalizeVille("vallauris"));
    expect(normalizeVille("Èze")).toBe("eze");
    expect(normalizeVille(undefined)).toBe("");
  });
});

describe("groupOverdueByCity", () => {
  const items = [
    wo("Nice", "2026-12-10"),
    wo("Cannes", "2026-12-01"),
    wo(" nice ", "2026-11-20"),
    wo("Èze", "2026-12-11"),
    wo("Antibes", "2026-12-20"), // pas en retard
    wo("Cannes", "2026-11-01", "termine"), // clos
    wo("Le Cannet", "2026-12-12"), // échéance aujourd'hui : pas en retard
    wo("eze", "2026-12-05"),
    wo("Écully", "2026-12-05"),
  ];
  const groups = groupOverdueByCity(items, today);

  it("regroupe par ville normalisée en gardant la première orthographe", () => {
    expect(groups.map((g) => g.ville)).toEqual([
      "Cannes",
      "Écully",
      "Èze",
      "Nice",
    ]);
    expect(groups.map((g) => g.count)).toEqual([1, 1, 2, 2]);
  });
  it("trie les bons du plus en retard au moins en retard", () => {
    const nice = groups.find((g) => g.ville === "Nice")!;
    expect(nice.items.map((i) => i.dateEcheance)).toEqual([
      "2026-11-20",
      "2026-12-10",
    ]);
    const eze = groups.find((g) => g.ville === "Èze")!;
    expect(eze.items.map((i) => i.dateEcheance)).toEqual([
      "2026-12-05",
      "2026-12-11",
    ]);
  });
  it("liste vide si rien en retard", () => {
    expect(groupOverdueByCity([wo("Nice", "2026-12-30")], today)).toEqual([]);
  });
  it("ville vide regroupée en dernier sous « Ville inconnue »", () => {
    const g = groupOverdueByCity(
      [wo("", "2026-12-01"), wo("Antibes", "2026-12-01")],
      today,
    );
    expect(g.map((x) => x.ville)).toEqual(["Antibes", "Ville inconnue"]);
  });
});

describe("groupByCity", () => {
  it("regroupe les bons ouverts, échéance la plus proche d’abord, sans échéance à la fin", () => {
    const g = groupByCity([
      wo("Nice", null),
      wo("Nice", "2026-12-20"),
      wo("NICE", "2026-12-01"),
      wo("Grasse", "2026-12-01", "annule"),
      wo("Antibes", "2026-12-25", "planifie"),
    ]);
    expect(g.map((x) => [x.ville, x.count])).toEqual([
      ["Antibes", 1],
      ["Nice", 3],
    ]);
    expect(g[1].items.map((i) => i.dateEcheance)).toEqual([
      "2026-12-01",
      "2026-12-20",
      null,
    ]);
  });
});

describe("dueSoon", () => {
  it("bons ouverts dont l’échéance est dans les N jours (aujourd’hui inclus)", () => {
    const list = [
      wo("Nice", "2026-12-15"),
      wo("Nice", "2026-12-12"),
      wo("Nice", "2026-12-16"),
      wo("Nice", "2026-12-11"), // en retard : exclu
      wo("Nice", "2026-12-13", "termine"),
      wo("Nice", null),
    ];
    expect(dueSoon(list, today).map((w) => w.dateEcheance)).toEqual([
      "2026-12-12",
      "2026-12-15",
    ]);
    expect(dueSoon(list, today, 4).map((w) => w.dateEcheance)).toEqual([
      "2026-12-12",
      "2026-12-15",
      "2026-12-16",
    ]);
  });
});
