/// <reference types="jest" />
import type { WorkOrder, WorkOrderStatus } from "@/types/models";

import {
  computeDateEcheance,
  daysLate,
  daysUntilDue,
  isIsoDate,
  isOpen,
  isOverdue,
  toIsoDate,
} from "./dates";

const wo = (
  dateEcheance: string | null,
  status: WorkOrderStatus = "a_planifier",
) => ({ dateEcheance, status }) as Pick<WorkOrder, "dateEcheance" | "status">;

describe("computeDateEcheance", () => {
  it("ajoute des jours calendaires", () => {
    expect(computeDateEcheance("2026-12-01", 10)).toBe("2026-12-11");
    expect(computeDateEcheance("2026-12-25", 10)).toBe("2027-01-04");
    expect(computeDateEcheance("2028-02-25", 5)).toBe("2028-03-01"); // année bissextile
    expect(computeDateEcheance("2026-12-12", 0)).toBe("2026-12-12");
  });
  it("traverse le changement d’heure sans décalage", () => {
    expect(computeDateEcheance("2026-03-28", 1)).toBe("2026-03-29");
    expect(computeDateEcheance("2026-10-24", 2)).toBe("2026-10-26");
  });
  it("retourne null si données manquantes ou invalides", () => {
    expect(computeDateEcheance("2026-12-01", null)).toBeNull();
    expect(computeDateEcheance(undefined, 5)).toBeNull();
    expect(computeDateEcheance("pas une date", 5)).toBeNull();
    expect(computeDateEcheance("2026-12-01", -1)).toBeNull();
    expect(computeDateEcheance("2026-12-01", Number.NaN)).toBeNull();
  });
});

describe("isOverdue / daysLate", () => {
  const today = "2026-12-12";
  it("en retard si échéance strictement passée et statut ouvert", () => {
    expect(isOverdue(wo("2026-12-11"), today)).toBe(true);
    expect(daysLate(wo("2026-12-11"), today)).toBe(1);
    expect(daysLate(wo("2026-11-30", "planifie"), today)).toBe(12);
  });
  it("pas en retard le jour de l’échéance ni après", () => {
    expect(isOverdue(wo("2026-12-12"), today)).toBe(false);
    expect(isOverdue(wo("2026-12-20"), today)).toBe(false);
    expect(daysLate(wo("2026-12-20"), today)).toBe(0);
  });
  it("jamais en retard si clos ou sans échéance", () => {
    for (const s of ["termine", "facture", "annule"] as WorkOrderStatus[]) {
      expect(isOverdue(wo("2026-01-01", s), today)).toBe(false);
      expect(daysLate(wo("2026-01-01", s), today)).toBe(0);
    }
    expect(isOverdue(wo(null), today)).toBe(false);
    expect(isOverdue(wo("en_cours" as string, "en_cours"), today)).toBe(false);
  });
  it("accepte Date et epoch ms pour aujourd’hui", () => {
    const d = new Date(2026, 11, 12, 23, 59);
    expect(daysLate(wo("2026-12-10"), d)).toBe(2);
    expect(daysLate(wo("2026-12-10"), d.getTime())).toBe(2);
  });
});

describe("helpers", () => {
  it("isOpen", () => {
    expect(isOpen({ status: "devis_a_faire" })).toBe(true);
    expect(isOpen({ status: "facture" })).toBe(false);
  });
  it("isIsoDate / toIsoDate / daysUntilDue", () => {
    expect(isIsoDate("2026-12-12")).toBe(true);
    expect(isIsoDate("2026-13-12")).toBe(false);
    expect(isIsoDate("12/12/2026")).toBe(false);
    expect(toIsoDate(new Date(2026, 0, 5, 8))).toBe("2026-01-05");
    expect(daysUntilDue(wo("2026-12-15"), "2026-12-12")).toBe(3);
    expect(daysUntilDue(wo("2026-12-10"), "2026-12-12")).toBe(-2);
    expect(daysUntilDue(wo(null), "2026-12-12")).toBeNull();
  });
});
