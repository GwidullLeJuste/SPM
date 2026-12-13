import {
  dejaCommande,
  documentACommander,
  materielDuDocument,
} from "@/lib/materiel-document";
import type { Report } from "@/types/models";

const doc = (p: Partial<Report>): Report =>
  ({
    id: "r1",
    type: "devis",
    lignes: [],
    postes: [],
    mesures: [],
    travauxRealises: "",
    resteAFaire: "",
    ...p,
  }) as Report;

describe("matériel lu dans un document", () => {
  it("devis : tablier avec les mesures et la couleur", () => {
    const r = doc({
      lignes: [
        {
          code: "X1",
          designation: "Remplacement tablier PVC blanc petite lame",
          quantite: 2,
          prixUnitaireHT: 1,
        },
        {
          code: "X2",
          designation: "Déplacement",
          quantite: 1,
          prixUnitaireHT: 1,
        },
      ],
      mesures: [
        { element: "Volet cuisine", largeur: "1,20 m", hauteur: "1350" },
      ],
    });
    expect(materielDuDocument(r)).toEqual([
      {
        cle: "tablier-vr",
        modele: "tablier-vr",
        titre: "Tablier de volet roulant",
        quantite: 2,
        details: {
          coloris: "Blanc",
          materiau: "PVC",
          lame: "Petite lame",
          largeur: "1200",
          hauteur: "1350",
        },
        source: "X1 Remplacement tablier PVC blanc petite lame",
      },
    ]);
  });
  it("attestation : seulement ce qui reste à faire, et pas un simple réglage", () => {
    const r = doc({
      type: "attestation",
      lignes: [
        { designation: "Remplacement serrure", quantite: 1, prixUnitaireHT: 1 },
      ],
      resteAFaire: "Réglage de la porte. Moteur radio à remplacer.",
    });
    const l = materielDuDocument(r);
    expect(l.map((x) => x.modele)).toEqual(["moteur-vr"]);
    expect(l[0].details).toEqual({ commande: "Radio" });
  });
  it("une seule proposition par matériel, aucune sans fourniture", () => {
    const r = doc({
      travauxRealises:
        "Changer le cylindre. Remplacer le cylindre de la cave. Graisser la serrure.",
    });
    expect(materielDuDocument(r).map((x) => x.modele)).toEqual(["cylindre"]);
  });
  it("quand proposer : attestation à reprendre, devis accepté", () => {
    expect(
      documentACommander({
        type: "attestation",
        etatIntervention: "a_reprendre",
      }),
    ).toBe(true);
    expect(
      documentACommander({ type: "attestation", etatIntervention: "terminee" }),
    ).toBe(false);
    expect(documentACommander({ type: "devis" })).toBe(false);
    expect(documentACommander({ type: "devis", accepteLe: 5 })).toBe(true);
  });
  it("pas deux fois la même commande pour un document", () => {
    const c = [
      { reportId: "r1", modele: "tablier-vr", materiel: "Tablier" },
      { reportId: "r1", modele: "autre", materiel: "Ferme-porte force 4" },
    ];
    expect(dejaCommande({ modele: "tablier-vr" }, "r1", c)).toBe(true);
    expect(dejaCommande({ modele: "tablier-vr" }, "r2", c)).toBe(false);
    expect(
      dejaCommande(
        { modele: "autre", materiel: "Ferme-porte force 4" },
        "r1",
        c,
      ),
    ).toBe(true);
    expect(
      dejaCommande({ modele: "autre", materiel: "Poignée" }, "r1", c),
    ).toBe(false);
  });
  it("ligne de fourniture sans modèle : « Autre matériel » à son nom", () => {
    const r = doc({
      lignes: [
        {
          code: "SE4-12",
          designation: "Fourniture et pose ferme-porte force 4",
          quantite: 2,
          prixUnitaireHT: 1,
        },
        {
          code: "SE4-2",
          designation: "Réglage ferme-porte",
          quantite: 4,
          prixUnitaireHT: 1,
        },
      ],
    });
    expect(
      materielDuDocument(r).map((x) => [x.modele, x.materiel, x.quantite]),
    ).toEqual([["autre", "Ferme-porte force 4", 2]]);
  });
});
