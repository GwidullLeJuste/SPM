/// <reference types="jest" />
import {
  approxSubstringDistance,
  findAmounts,
  findDates,
  findPercents,
  fixOcrDigits,
  makeIsoDate,
  normUpper,
  titleCase,
  toKey,
} from "./normalize";

const values = (s: string) => findAmounts(s).map((a) => a.value);
const kinds = (s: string) => findAmounts(s).map((a) => `${a.value}:${a.kind}`);

describe("normUpper / toKey / fixOcrDigits", () => {
  it("garde la même longueur", () => {
    for (const s of [
      "Déjà payé € 12,50",
      "Œuvre ß",
      "T0TAL TTC 45,90",
      "café 😀 ok",
    ]) {
      expect(normUpper(s)).toHaveLength(s.length);
      expect(toKey(s)).toHaveLength(s.length);
      expect(fixOcrDigits(s)).toHaveLength(s.length);
    }
  });

  it("retire les accents et met en majuscules", () => {
    expect(normUpper("Net à payer — Échéance")).toBe("NET A PAYER — ECHEANCE");
  });

  it("corrige les chiffres pris pour des lettres dans les mots", () => {
    expect(toKey("T0TAL TTC")).toBe("TOTAL TTC");
    expect(toKey("LER0Y MERL1N")).toBe("LEROY MERLIN");
    expect(toKey("T0TAL 45,90")).toBe("TOTAL 45,90");
    expect(toKey("SP95 E10")).toBe("SP95 E10");
    expect(toKey("BA13")).toBe("BA13");
  });

  it("corrige les lettres prises pour des chiffres dans les nombres", () => {
    expect(fixOcrDigits("4O,9O €")).toBe("40,90 €");
    expect(fixOcrDigits("12/l2/2O26")).toBe("12/12/2026");
    expect(fixOcrDigits("TVA 2O,OO%")).toBe("TVA 20,00%");
    expect(fixOcrDigits("BIDON 5l")).toBe("BIDON 5l");
    expect(fixOcrDigits("TOTAL EURO")).toBe("TOTAL EURO");
  });
});

describe("findAmounts", () => {
  it("lit les formats français et anglais", () => {
    expect(values("TOTAL 45,90")).toEqual([45.9]);
    expect(values("TOTAL 45.90")).toEqual([45.9]);
    expect(values("45,90 €")).toEqual([45.9]);
    expect(values("EUR 45,90")).toEqual([45.9]);
    expect(values("45,90EUR")).toEqual([45.9]);
    expect(values("MONTANT 1 234,56 EUR")).toEqual([1234.56]);
    expect(values("MONTANT 1.234,56")).toEqual([1234.56]);
    expect(values("TOTAL 45 ,90")).toEqual([45.9]);
    expect(values("REMISE -3,00")).toEqual([-3]);
    expect(values("TOTAL 45 €")).toEqual([45]);
  });

  it("ignore les dates, heures, téléphones et prix à 3 décimales", () => {
    expect(values("12.12.26 14:32")).toEqual([]);
    expect(values("TEL 04.93.12.34.56")).toEqual([]);
    expect(values("PRIX 1,789")).toEqual([]);
    expect(values("12/12/2026")).toEqual([]);
  });

  it("reconnaît pourcentages, prix unitaires et quantités", () => {
    expect(kinds("TVA 20,00% 7,65")).toEqual(["20:percent", "7.65:money"]);
    expect(kinds("PRIX 1,79 €/L")).toEqual(["1.79:unitPrice"]);
    expect(kinds("VOLUME 38,52 L")).toEqual(["38.52:quantity"]);
    expect(kinds("2 x 12,50  25,00")).toEqual(["12.5:unitPrice", "25:money"]);
  });
});

describe("findPercents", () => {
  it("lit les taux", () => {
    expect(findPercents("TVA 20 % 30,20").map((r) => r.value)).toEqual([20]);
    expect(findPercents("5,5% 2.10% 20,00%").map((r) => r.value)).toEqual([
      5.5, 2.1, 20,
    ]);
  });
});

describe("findDates", () => {
  const isos = (s: string) => findDates(s).map((d) => d.iso);
  it("lit les formats numériques", () => {
    expect(isos("LE 12/12/2026 A 14:32")).toEqual(["2026-12-12"]);
    expect(isos("12/12/26")).toEqual(["2026-12-12"]);
    expect(isos("05-11-2026")).toEqual(["2026-11-05"]);
    expect(isos("05.11.26")).toEqual(["2026-11-05"]);
    expect(isos("2026-11-05")).toEqual(["2026-11-05"]);
  });
  it("lit les mois en lettres", () => {
    expect(isos("12 déc. 2026")).toEqual(["2026-12-12"]);
    expect(isos("1er janvier 2026")).toEqual(["2026-01-01"]);
    expect(isos("3 SEPT 26")).toEqual(["2026-09-03"]);
  });
  it("refuse les dates impossibles", () => {
    expect(isos("31/02/2026")).toEqual([]);
    expect(isos("04-93-12")).toEqual([]);
    expect(makeIsoDate(29, 2, 2028)).toBe("2028-02-29");
    expect(makeIsoDate(29, 2, 2027)).toBeUndefined();
  });
});

describe("titleCase", () => {
  it("met en forme un nom", () => {
    expect(titleCase("LE BISTROT DU PORT")).toBe("Le Bistrot du Port");
    expect(titleCase("QUINCAILLERIE  DUPONT SARL")).toBe(
      "Quincaillerie Dupont SARL",
    );
    expect(titleCase("L'ATELIER JEAN-MARC")).toBe("L'Atelier Jean-Marc");
  });
});

describe("approxSubstringDistance", () => {
  it("mesure la distance à la meilleure sous-chaîne", () => {
    expect(approxSubstringDistance("LEROYMERLIN", "WWWLEROYMERLINFR")).toBe(0);
    expect(approxSubstringDistance("CASTORAMA", "C4STORAMANICE")).toBe(1);
    expect(approxSubstringDistance("CEDEO", "NICECEDEX")).toBe(1);
    expect(approxSubstringDistance("ABC", "")).toBe(3);
  });
});
