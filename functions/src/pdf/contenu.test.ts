import { CACHET_PATH, htmlDuDocument, versDataUri, type LecteurFichiers } from "./contenu";
import type { Report } from "../partage/models";

const lecteur = (): LecteurFichiers & { lus: string[] } => {
  const lus: string[] = [];
  return {
    lus,
    image: async (p) => {
      lus.push(p);
      return `data:image/png;base64,${Buffer.from(p).toString("base64")}`;
    },
    entreprise: async () => ({ rib: "FR76 RIB SECRET", nom: "SPM" }),
    nomUtilisateur: async () => "Romain",
  };
};

const doc = (x: Partial<Report>): Report =>
  ({
    type: "attestation",
    status: "finalise",
    numeroBon: "1",
    bailleur: "B",
    residence: "R",
    adresse: {},
    lignes: [],
    constat: "",
    travauxRealises: "",
    objet: "",
    dateIntervention: "2026-12-17",
    authorId: "u1",
    photos: [
      { kind: "apres", path: "reports/a1/p.jpg" },
      { kind: "apres", path: "reports/autre/p.jpg" },
      { kind: "apres", path: "parametres/cachet.jpg" },
      { kind: "apres", path: "reports/a1/../../x.jpg" },
    ],
    ...x,
  }) as unknown as Report;

describe("htmlDuDocument", () => {
  it("attestation : photos du document seulement, cachet, texte échappé, pas de script", async () => {
    const l = lecteur();
    const html = await htmlDuDocument("a1", doc({ constat: '<script>alert(1)</script><img src="http://x">' }), l);
    expect(l.lus.sort()).toEqual([CACHET_PATH, "reports/a1/p.jpg"].sort());
    expect(html).not.toContain("<script>alert");
    expect(html).not.toMatch(/src="http/);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('class="cachet"');
  });

  it("devis officiel : avec les prix et le RIB, établi par l'auteur, sans cachet", async () => {
    const l = lecteur();
    const html = await htmlDuDocument(
      "a1",
      doc({ type: "devis", lignes: [{ designation: "Joint", quantite: 2, prixUnitaireHT: 10 } as never] }),
      l,
    );
    expect(html).toContain("FR76 RIB SECRET");
    expect(html).toContain("Établi par : Romain");
    expect(html).toMatch(/PU HT/);
    expect(l.lus).not.toContain(CACHET_PATH);
  });
});

describe("versDataUri", () => {
  it("images seulement, taille bornée", () => {
    expect(versDataUri("image/jpeg", 3, Buffer.from("abc"))).toBe("data:image/jpeg;base64,YWJj");
    expect(versDataUri("text/html", 3, Buffer.from("abc"))).toBeNull();
    expect(versDataUri("image/svg+xml", 3, Buffer.from("abc"))).toBeNull();
    expect(versDataUri("image/png", 50 * 1024 * 1024, Buffer.from("abc"))).toBeNull();
  });
});
