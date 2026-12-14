/// <reference types="jest" />
import type { Absence } from "@/types/models";

import {
  absenceSur,
  absentsSur,
  chevauchement,
  joursAbsence,
  periodeAbsence,
  remplacerAssignes,
} from "./absences";

const abs = (extra: Partial<Absence> = {}): Absence => ({
  id: "a1",
  uid: "romain",
  motif: "conges",
  du: "2026-12-22",
  au: "2027-01-02",
  remplacant: "ludwig",
  createdBy: "romain",
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});
const ms = (iso: string, h: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setHours(h);
  return d.getTime();
};

describe("absences", () => {
  it("bloque un créneau pendant l'absence, premier et dernier jour compris", () => {
    const a = [abs()];
    const slot = (iso: string) => ({ start: ms(iso, 9), end: ms(iso, 10) });
    expect(absenceSur(a, "romain", slot("2026-12-22"))).not.toBeNull();
    expect(absenceSur(a, "romain", slot("2027-01-02"))).not.toBeNull();
    expect(absenceSur(a, "romain", slot("2026-12-21"))).toBeNull();
    expect(absenceSur(a, "romain", slot("2027-01-03"))).toBeNull();
    expect(absenceSur(a, "ludwig", slot("2026-12-23"))).toBeNull();
    expect(absentsSur(a, ["ludwig", "romain"], slot("2026-12-23"))).toHaveLength(1);
  });

  it("passe les rendez-vous au remplaçant, sans doublon", () => {
    expect(remplacerAssignes(["romain"], "romain", "ludwig")).toEqual(["ludwig"]);
    expect(remplacerAssignes(["ludwig", "romain"], "romain", "ludwig")).toEqual(["ludwig"]);
    expect(remplacerAssignes(["romain", "paul"], "romain", null)).toEqual(["paul"]);
  });

  it("repère les absences qui se chevauchent", () => {
    const a = [abs()];
    expect(chevauchement(a, { uid: "romain", du: "2027-01-02", au: "2027-01-05" })).not.toBeNull();
    expect(chevauchement(a, { uid: "romain", du: "2027-01-03", au: "2027-01-05" })).toBeNull();
    expect(chevauchement(a, { uid: "romain", du: "2026-12-24", au: "2026-12-24" }, "a1")).toBeNull();
  });

  it("décrit la période", () => {
    expect(periodeAbsence(abs())).toBe("du 22/12 au 02/01");
    expect(periodeAbsence(abs({ au: "2026-12-22" }))).toBe("le 22/12");
    expect(joursAbsence(abs())).toBe(12);
  });
});
