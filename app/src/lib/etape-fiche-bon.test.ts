import type { Report, WorkOrder } from "@/types/models";

import { etapeFicheBon } from "./etape-fiche-bon";

jest.mock("@/services/workOrders", () => ({ updateWorkOrder: jest.fn() }));

const H = (h: number) => new Date(2026, 11, 14, h).getTime();
const bon = (p: Partial<WorkOrder> = {}) =>
  ({
    id: "a",
    numeroBon: "BT a",
    rdv: { start: H(15), end: H(16) },
    assignedTo: ["u1"],
    status: "planifie",
    adresse: { rue: "12 rue des Lilas", ville: "Cannes" },
    ...p,
  }) as WorkOrder;
const att = (p: Partial<Report>) =>
  ({
    id: "r1",
    type: "attestation",
    workOrderId: "a",
    numeroBon: "BT a",
    status: "brouillon",
    ...p,
  }) as Report;

describe("etapeFicheBon", () => {
  it("rien si le bon n'est pas à moi ou sans compte", () => {
    expect(etapeFicheBon(bon(), [], "u2")).toBeNull();
    expect(etapeFicheBon(bon(), [], null)).toBeNull();
  });

  it("Je commence tout de suite, même avant l'heure (Y aller est juste au-dessus)", () => {
    expect(etapeFicheBon(bon(), [], "u1")?.etape).toBe("commencer");
    expect(
      etapeFicheBon(bon({ status: "a_planifier", rdv: null }), [], "u1")?.etape,
    ).toBe("commencer");
  });

  it("en cours : attestation à faire, à finir, puis Terminé", () => {
    const w = bon({ status: "en_cours" });
    expect(etapeFicheBon(w, [], "u1")?.etape).toBe("attestation");
    expect(etapeFicheBon(w, [att({})], "u1")).toEqual({
      etape: "finir_attestation",
      attestationId: "r1",
    });
    expect(etapeFicheBon(w, [att({ status: "finalise" })], "u1")).toEqual({
      etape: "terminer",
      attestationId: "r1",
    });
  });

  it("rien pour un bon fait, annulé ou un devis à faire", () => {
    for (const status of [
      "termine",
      "facture",
      "annule",
      "devis_a_faire",
    ] as const)
      expect(etapeFicheBon(bon({ status }), [], "u1")).toBeNull();
  });
});
