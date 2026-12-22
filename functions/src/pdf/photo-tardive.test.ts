import { empreintePdf, photoTardive, type DocPdf } from "./decision";

const T = 1_800_000_000_000;
const chemin = "reports/a/photos/apres-O-1.jpg";
const doc = { type: "attestation", status: "finalise", photos: [{ kind: "apres", path: chemin }] } as unknown as DocPdf;

describe("photo arrivée après le PDF", () => {
  it("arrivée après le début du rendu : PDF à refaire", () => {
    expect(photoTardive(doc, { debut: T }, chemin, T + 1000)).toBe(true);
  });
  it("déjà là au moment du rendu, PDF pas encore commencé, brouillon ou photo inconnue : rien", () => {
    expect(photoTardive(doc, { debut: T }, chemin, T - 60_000)).toBe(false);
    expect(photoTardive(doc, null, chemin, T)).toBe(false);
    expect(photoTardive({ ...doc, status: "brouillon" }, { debut: T }, chemin, T + 1000)).toBe(false);
    expect(photoTardive(doc, { debut: T }, "reports/a/photos/autre.jpg", T + 1000)).toBe(false);
  });
  it("la date d'arrivée change l'empreinte, pas son absence", () => {
    expect(empreintePdf({ ...doc, photosArriveesLe: T })).not.toBe(empreintePdf(doc));
  });
});
