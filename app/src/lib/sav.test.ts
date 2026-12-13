import { bonsPourSav, evenementSav } from "@/lib/sav";
import type { Report, WorkOrder } from "@/types/models";

const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id,
    numeroBon: `2026 ${id}`,
    bailleur: "Erilia",
    residence: "Les Mimosas",
    adresse: { rue: "1 rue A", ville: "Cannes" },
    lieuType: "logement_occupe",
    locataire: { nom: "M. Martin" },
    objet: "Volet bloqué",
    status: "termine",
    assignedTo: [],
    rdv: null,
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as WorkOrder;

const att = (wo: string, p: Partial<Report> = {}): Report =>
  ({
    id: `r-${wo}`,
    type: "attestation",
    workOrderId: wo,
    dateIntervention: "2026-12-01",
    etatIntervention: "terminee",
    ...p,
  }) as Report;

describe("bonsPourSav", () => {
  it("garde les bons où l'on est passé, sans les bons à faire ni annulés", () => {
    const l = bonsPourSav(
      [
        bon("a"),
        bon("b", { status: "a_planifier" }),
        bon("c", { status: "annule" }),
        bon("d", { status: "planifie" }),
      ],
      [],
    );
    expect(l.map((x) => x.wo.id)).toEqual(["a"]);
  });
  it("met en tête les bons dont l'attestation dit « il reste à faire »", () => {
    const l = bonsPourSav(
      [bon("a", { updatedAt: 5 }), bon("b", { updatedAt: 1 })],
      [att("b", { etatIntervention: "a_reprendre", resteAFaire: "Peinture" })],
    );
    expect(l.map((x) => [x.wo.id, x.resteAFaire])).toEqual([
      ["b", "Peinture"],
      ["a", null],
    ]);
  });
  it("cherche par n°, résidence ou locataire", () => {
    const l = bonsPourSav(
      [bon("a"), bon("b", { residence: "Le Port" })],
      [],
      "port",
    );
    expect(l.map((x) => x.wo.id)).toEqual(["b"]);
  });
});

it("evenementSav", () => {
  const e = evenementSav({ wo: bon("a"), resteAFaire: "Peinture" });
  expect(e).toMatchObject({
    titre: "SAV · BT 2026 a · Les Mimosas",
    workOrderId: "a",
    sav: true,
  });
  expect(e.notes).toBe("Reste à faire : Peinture\nVolet bloqué");
});
