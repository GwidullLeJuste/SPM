import { COTE_MAX_PHOTO, tailleReduite } from "./taille-photo";

describe("taille des photos envoyées", () => {
  it("réduit le plus grand côté", () => {
    expect(tailleReduite(4032, 3024)).toEqual({ width: COTE_MAX_PHOTO });
    expect(tailleReduite(3024, 4032)).toEqual({ height: COTE_MAX_PHOTO });
  });
  it("laisse les petites photos et les tailles inconnues", () => {
    expect(tailleReduite(1200, 900)).toBeNull();
    expect(tailleReduite(1600, 1600)).toBeNull();
    expect(tailleReduite(undefined, 900)).toBeNull();
  });
});
