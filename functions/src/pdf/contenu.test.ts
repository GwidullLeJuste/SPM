import { CACHET_PATH, htmlDuDocument, PHOTOS_OCTETS_MAX, versDataUri, type LecteurFichiers } from "./contenu";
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

describe("photos bornées (N5)", () => {
  it("photo absente ou trop lourde : dit dans le PDF, attestation et devis", async () => {
    for (const type of ["attestation", "devis"] as const) {
      const html = await htmlDuDocument(
        "a1",
        doc({ type, photos: [{ kind: "apres", path: "reports/a1/x.jpg" }] as never }),
        { ...lecteur(), image: async () => null },
      );
      expect(html).toContain("Autres photos (1) disponibles sur demande");
    }
  });

  const avecPhotos = (chemins: string[]) => doc({ photos: chemins.map((path) => ({ kind: "apres", path })) as never });

  it("même photo citée cent fois : lue une seule fois", async () => {
    const l = lecteur();
    await htmlDuDocument("a1", avecPhotos(Array(100).fill("reports/a1/p.jpg")), l);
    expect(l.lus.filter((p) => p === "reports/a1/p.jpg")).toHaveLength(1);
  });

  it("une photo lue à la fois, et arrêt au volume maximal avec un avertissement", async () => {
    let enCours = 0;
    let max = 0;
    let lues = 0;
    const avertis: string[] = [];
    const grosse = `data:image/jpeg;base64,${"A".repeat(16 * 1024 * 1024)}`; // 12 Mo
    const html = await htmlDuDocument(
      "a1",
      avecPhotos(Array.from({ length: 100 }, (_, i) => `reports/a1/${i}.jpg`)),
      {
        ...lecteur(),
        image: async (p) => {
          if (p === CACHET_PATH) return null;
          max = Math.max(max, ++enCours);
          await Promise.resolve();
          enCours--;
          lues++;
          return grosse;
        },
        avertir: (m) => void avertis.push(m),
      },
    );
    expect(max).toBe(1);
    expect(lues * 12 * 1024 * 1024).toBeLessThanOrEqual(PHOTOS_OCTETS_MAX + 12 * 1024 * 1024);
    expect(html.length).toBeLessThan((PHOTOS_OCTETS_MAX * 4) / 3 + 1024 * 1024);
    expect(avertis).toHaveLength(1);
    // Écrit dans le PDF : personne ne croit qu'il est complet
    expect(/Autres photos \(\d+\) disponibles sur demande/.test(html)).toBe(true);
  });
});

describe("signature (F30)", () => {
  it("adresse d'un autre site jamais mise dans le document", async () => {
    const html = await htmlDuDocument(
      "a1",
      doc({
        signature: { nom: "L", image: "https://espion.example/p.gif" } as never,
        intervenant: { uid: "u", nom: "I", image: "https://espion.example/q.gif" } as never,
      }),
      lecteur(),
    );
    expect(html).not.toContain("espion.example");
    expect(html).toContain("Non signé");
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
