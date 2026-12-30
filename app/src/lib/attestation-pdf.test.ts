import { attestationFileName, attestationHtml } from "./attestation-pdf";
import type { Report } from "@/types/models";

const base: Report = {
  id: "r1",
  type: "attestation",
  workOrderId: "w1",
  numeroBon: "123",
  bailleur: "Bailleur Test",
  residence: "Les Tilleuls",
  adresse: { rue: "1 rue des Essais", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: { nom: "Martin Paul", telephone: "0600000001" },
  objet: "Volet bloqué",
  dateIntervention: "2026-12-01",
  constat: "Treuil cassé",
  travauxRealises: "Remplacement du treuil",
  lignes: [
    {
      code: "X1",
      designation: "Treuil <neuf>",
      quantite: 1,
      prixUnitaireHT: 10,
    },
  ],
  tauxTVA: 10,
  totalHT: 10,
  totalTTC: 11,
  photoPaths: [],
  status: "brouillon",
  authorId: "u1",
  createdAt: 0,
  updatedAt: 0,
  intervenant: {
    uid: "u1",
    nom: "Julien Test",
    image: "data:image/svg+xml,a",
    signedAt: 1,
  },
};

it("nomme le fichier avec le locataire et l’intervenant", () => {
  expect(attestationFileName(base)).toBe(
    "Attestation - Martin Paul - Julien Test",
  );
  expect(
    attestationFileName({ ...base, locataire: null, intervenant: null }),
  ).toBe("Attestation - Les Tilleuls");
});

it("met le cachet, la signature de l’intervenant et échappe le texte", () => {
  const html = attestationHtml(base, { cachet: "cachet.jpg" });
  expect(html).toContain("Intervenant : Julien Test");
  expect(html).toContain('class="cachet" src="cachet.jpg"');
  expect(html).toContain("Treuil &lt;neuf&gt;");
  expect(html).toContain("Intervention terminée");
  expect(
    attestationHtml({
      ...base,
      etatIntervention: "a_reprendre",
      resteAFaire: "Peinture",
    }),
  ).toContain("<b>Reste à faire :</b> Peinture");
});

it("range les photos : avant, défauts existants, après", () => {
  const html = attestationHtml(base, {
    photos: [
      { kind: "apres", src: "c.jpg" },
      { kind: "defaut", src: "b.jpg", legende: "Rideau déchiré" },
      { kind: "avant", src: "a.jpg" },
    ],
  });
  const ordre = ["a.jpg", "b.jpg", "c.jpg"].map((x) =>
    html.indexOf(`src="${x}"`),
  );
  expect(ordre.every((n, k) => n > 0 && (k === 0 || n > ordre[k - 1]))).toBe(
    true,
  );
  expect(html).toContain("Photos des défauts existants");
  expect(html).toContain("<figcaption>Rideau déchiré</figcaption>");
});

it("nomme un devis « Devis - … »", () => {
  expect(attestationFileName({ ...base, type: "devis" })).toMatch(/^Devis - /);
});

it("reprend l'avis du locataire quand c'est lui qui signe", () => {
  const signature = {
    signataire: "locataire" as const,
    nom: "Martin Paul",
    image: "data:image/svg+xml,b",
    signedAt: 2,
  };
  const html = attestationHtml({
    ...base,
    signature,
    avisLocataire: { note: 4, texte: "Rapide <et> propre" },
  });
  expect(html).toContain("Avis du locataire");
  expect(html).toContain("<b>4/5</b>");
  expect(html).toContain("Rapide &lt;et&gt; propre");
  expect(
    attestationHtml({
      ...base,
      signature: { ...signature, signataire: "gestionnaire" },
      avisLocataire: { note: 4 },
    }),
  ).not.toContain("Avis du locataire");
  expect(attestationHtml(base)).not.toContain("Avis du locataire");
});

it("montre le type et les lieux, échappés, sans ce qui n'est pas du texte", () => {
  const html = attestationHtml({
    ...base,
    typesElement: ["Volet roulant", "<b>x</b>"],
    lieux: ["Séjour", "Chambre", 3 as unknown as string],
  });
  expect(html).toContain("Volet roulant, &lt;b&gt;x&lt;/b&gt;");
  expect(html).toContain(">Lieux<");
  expect(html).toContain("Séjour, Chambre<");
  expect(attestationHtml(base)).not.toContain(">Lieu");
});
