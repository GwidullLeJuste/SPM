/// <reference types="jest" />
import {
  computeTotals,
  formatAdresse,
  formatDateFr,
  formatEuro,
  formatPhoneFr,
  formatSlot,
  lieuTypeLabel,
  mapsLink,
  roleLabel,
  roundCents,
  statusColor,
  statusLabel,
  telLink,
} from "./format";

describe("dates", () => {
  it("formatDateFr", () => {
    expect(formatDateFr("2026-12-14")).toBe("lun. 14 déc.");
    expect(formatDateFr(new Date(2026, 1, 3))).toBe("mar. 3 févr.");
    expect(formatDateFr(null)).toBe("");
    expect(formatDateFr("n’importe quoi")).toBe("");
  });
  it("formatSlot", () => {
    const start = new Date(2026, 11, 14, 9, 0).getTime();
    const end = new Date(2026, 11, 14, 10, 30).getTime();
    expect(formatSlot({ start, end })).toBe("lun. 14 déc. · 09:00–10:30");
    const end2 = new Date(2026, 11, 15, 8, 0).getTime();
    expect(formatSlot({ start, end: end2 })).toBe(
      "lun. 14 déc. 09:00 – mar. 15 déc. 08:00",
    );
    expect(formatSlot(null)).toBe("");
  });
});

describe("téléphone", () => {
  it("formatPhoneFr", () => {
    expect(formatPhoneFr("0612345678")).toBe("06 12 34 56 78");
    expect(formatPhoneFr("06.12.34.56.78")).toBe("06 12 34 56 78");
    expect(formatPhoneFr("+33612345678")).toBe("+33 6 12 34 56 78");
    expect(formatPhoneFr("+33 (0)6 12 34 56 78")).toBe("+33 6 12 34 56 78");
    expect(formatPhoneFr("0033612345678")).toBe("+33 6 12 34 56 78");
    expect(formatPhoneFr("12345")).toBe("12345");
    expect(formatPhoneFr(undefined)).toBe("");
  });
  it("telLink", () => {
    expect(telLink("06 12 34 56 78")).toBe("tel:0612345678");
    expect(telLink("+33 6 12 34 56 78")).toBe("tel:+33612345678");
    expect(telLink("")).toBe("");
    expect(telLink("abc")).toBe("");
  });
});

describe("adresse", () => {
  const a = {
    rue: "12 avenue des Fleurs, Bât B",
    codePostal: "06000",
    ville: "Nice",
  };
  it("formatAdresse", () => {
    expect(formatAdresse(a)).toBe("12 avenue des Fleurs, Bât B, 06000 Nice");
    expect(formatAdresse({ rue: "", ville: "Nice" })).toBe("Nice");
  });
  it("mapsLink", () => {
    const q = encodeURIComponent("12 avenue des Fleurs, Bât B, 06000 Nice");
    expect(mapsLink(a, "ios")).toBe(`https://maps.apple.com/?q=${q}`);
    expect(mapsLink(a, "android")).toBe(`geo:0,0?q=${q}`);
    expect(mapsLink(a)).toBe(
      `https://www.google.com/maps/search/?api=1&query=${q}`,
    );
    expect(mapsLink("Nice", "ios")).toBe("https://maps.apple.com/?q=Nice");
  });
});

describe("libellés", () => {
  it("statuts, lieux, rôles", () => {
    expect(statusLabel("a_planifier")).toBe("À planifier");
    expect(statusLabel("facture")).toBe("Facturé");
    expect(statusColor("planifie")).toMatch(/^#[0-9A-F]{6}$/i);
    expect(lieuTypeLabel("parties_communes")).toBe("Parties communes");
    expect(roleLabel("secretaire")).toBe("Secrétaire");
  });
});

describe("montants", () => {
  it("roundCents", () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundCents(Number.NaN)).toBe(0);
  });
  it("formatEuro", () => {
    expect(formatEuro(1234.5)).toBe("1 234,50 €");
    expect(formatEuro(0)).toBe("0,00 €");
    expect(formatEuro(1234567.891)).toBe("1 234 567,89 €");
    expect(formatEuro(-12.3)).toBe("-12,30 €");
    expect(formatEuro(undefined)).toBe("0,00 €");
  });
  it("computeTotals", () => {
    expect(
      computeTotals(
        [
          { quantite: 2, prixUnitaireHT: 45.5 },
          { quantite: 1.5, prixUnitaireHT: 33.33 },
        ],
        10,
      ),
    ).toEqual({ totalHT: 141, totalTVA: 14.1, totalTTC: 155.1 });
    expect(computeTotals([{ quantite: 3, prixUnitaireHT: 19.99 }], 20)).toEqual(
      {
        totalHT: 59.97,
        totalTVA: 11.99,
        totalTTC: 71.96,
      },
    );
    expect(computeTotals([], 10)).toEqual({
      totalHT: 0,
      totalTVA: 0,
      totalTTC: 0,
    });
  });
});
