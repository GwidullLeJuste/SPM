import { creneauLisible, jourIso, numeroUrgence, parisVersMs, plusJours } from "./dates";

describe("dates (heure de Nice)", () => {
  it("hiver : UTC+1", () => {
    expect(parisVersMs("2026-12-16", "10:00")).toBe(Date.UTC(2026, 11, 16, 9, 0));
  });
  it("été : UTC+2", () => {
    expect(parisVersMs("2026-07-01", "9h30")).toBe(Date.UTC(2026, 6, 1, 7, 30));
  });
  it("refuse une date impossible", () => {
    expect(parisVersMs("2026-02-31", "10:00")).toBeNull();
    expect(parisVersMs("16/12/2026", "10:00")).toBeNull();
    expect(parisVersMs("2026-12-16", "25:00")).toBeNull();
  });
  it("lit et écrit à l'heure de Paris", () => {
    const t = Date.UTC(2026, 11, 15, 23, 30); // 00:30 le 16 à Nice
    expect(jourIso(t)).toBe("2026-12-16");
    expect(numeroUrgence(t)).toBe("URG-20261216-003000");
    expect(creneauLisible({ start: t, end: t + 3_600_000 })).toBe("mercredi 16/12/2026 de 00:30 à 01:30");
    expect(plusJours("2026-12-31", 1)).toBe("2027-01-01");
  });
});
