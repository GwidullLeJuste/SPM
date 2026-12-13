import {
  formatNumeroDevis,
  lireProchainNumero,
  prochainApres,
} from "@/lib/numero-devis";

describe("numéro de devis", () => {
  it("format D + nombre", () => {
    expect(formatNumeroDevis(1250)).toBe("D1250");
  });
  it("lit le prochain numéro saisi", () => {
    expect(lireProchainNumero("1250")).toBe(1250);
    expect(lireProchainNumero(" d1250 ")).toBe(1250);
    expect(lireProchainNumero("0")).toBeNull();
    expect(lireProchainNumero("12a")).toBeNull();
    expect(lireProchainNumero("")).toBeNull();
  });
  it("propose le numéro qui suit le plus grand", () => {
    expect(prochainApres(["D10", "D9", "", undefined, "X3"])).toBe(11);
    expect(prochainApres([])).toBeNull();
  });
});
