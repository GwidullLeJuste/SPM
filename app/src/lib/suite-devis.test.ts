import {
  devisAccepte,
  patchSuite,
  peutPoserSuite,
  suiteDe,
} from "@/lib/suite-devis";

describe("suite d'un devis", () => {
  it("lit l'ancien champ accepteLe", () => {
    expect(suiteDe({ type: "devis", accepteLe: 5 })).toBe("accepte");
    expect(suiteDe({ type: "devis" })).toBeNull();
    expect(suiteDe({ type: "attestation", accepteLe: 5 })).toBeNull();
    expect(suiteDe({ type: "devis", accepteLe: 5, suiteDevis: "paye" })).toBe(
      "paye",
    );
  });
  it("garde la date d'acceptation jusqu'au paiement, l'efface si refusé", () => {
    expect(patchSuite({ accepteLe: 3 }, "facture", 9)).toEqual({
      suiteDevis: "facture",
      suiteDevisLe: 9,
      accepteLe: 3,
    });
    expect(patchSuite({}, "travaux_faits", 9).accepteLe).toBe(9);
    expect(patchSuite({ accepteLe: 3 }, "refuse", 9).accepteLe).toBeNull();
    expect(patchSuite({ accepteLe: 3 }, null, 9)).toEqual({
      suiteDevis: null,
      suiteDevisLe: null,
      accepteLe: null,
    });
    expect(devisAccepte({ type: "devis", suiteDevis: "refuse" })).toBe(false);
    expect(devisAccepte({ type: "devis", suiteDevis: "paye" })).toBe(true);
  });
  it("facturé et payé : patron et secrétaires seulement", () => {
    expect(peutPoserSuite(false, "accepte", "travaux_faits")).toBe(true);
    expect(peutPoserSuite(false, "travaux_faits", "facture")).toBe(false);
    expect(peutPoserSuite(false, "paye", "accepte")).toBe(false);
    expect(peutPoserSuite(true, "facture", "paye")).toBe(true);
  });
});
