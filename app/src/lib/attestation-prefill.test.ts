import {
  constatPourRetour,
  lignesPourNouvelleAttestation,
  devisDuBon,
  lignesDepuisDevis,
} from "@/lib/attestation-prefill";
import type { Report, ReportLine } from "@/types/models";

const doc = (p: Partial<Report>): Report =>
  ({
    id: "r",
    type: "attestation",
    workOrderId: "wo1",
    dateIntervention: "2026-12-01",
    status: "brouillon",
    lignes: [],
    updatedAt: 1,
    ...p,
  }) as Report;

const ligne = (p: Partial<ReportLine>): ReportLine => ({
  code: "ME2-7",
  designation: "Remplacement serrure",
  quantite: 2,
  unite: "U",
  prixUnitaireHT: 45,
  ...p,
});

describe("constat d'un retour (SAV)", () => {
  it("reprend le « reste à faire » de la dernière attestation du bon", () => {
    const docs = [
      doc({
        id: "a",
        dateIntervention: "2026-11-01",
        etatIntervention: "a_reprendre",
        resteAFaire: "Ancien",
      }),
      doc({
        id: "b",
        dateIntervention: "2026-12-01",
        etatIntervention: "a_reprendre",
        resteAFaire: "  Poser la plinthe  ",
      }),
    ];
    expect(constatPourRetour("wo1", docs)).toBe("Poser la plinthe");
  });

  it("ne reprend rien si la dernière attestation est terminée", () => {
    const docs = [
      doc({
        id: "a",
        dateIntervention: "2026-11-01",
        etatIntervention: "a_reprendre",
        resteAFaire: "Ancien",
      }),
      doc({
        id: "b",
        dateIntervention: "2026-12-01",
        etatIntervention: "terminee",
        resteAFaire: "Vieux texte",
      }),
    ];
    expect(constatPourRetour("wo1", docs)).toBeNull();
  });

  it("ignore les autres bons, les devis et les textes vides", () => {
    const docs = [
      doc({
        workOrderId: "wo2",
        etatIntervention: "a_reprendre",
        resteAFaire: "X",
      }),
      doc({ type: "devis", etatIntervention: "a_reprendre", resteAFaire: "Y" }),
      doc({ etatIntervention: "a_reprendre", resteAFaire: "   " }),
    ];
    expect(constatPourRetour("wo1", docs)).toBeNull();
  });
});

describe("devis du bon pour les lignes de l'attestation", () => {
  it("préfère le devis accepté", () => {
    const docs = [
      doc({ id: "f", type: "devis", status: "finalise", updatedAt: 9 }),
      doc({
        id: "acc",
        type: "devis",
        status: "envoye",
        accepteLe: 5,
        updatedAt: 2,
      }),
    ];
    expect(devisDuBon("wo1", docs)?.id).toBe("acc");
  });

  it("sinon le devis validé le plus récent, jamais un brouillon ni un refusé", () => {
    const docs = [
      doc({
        id: "brouillon",
        type: "devis",
        status: "brouillon",
        updatedAt: 50,
      }),
      doc({
        id: "refuse",
        type: "devis",
        status: "envoye",
        suiteDevis: "refuse",
        updatedAt: 40,
      }),
      doc({ id: "vieux", type: "devis", status: "finalise", updatedAt: 1 }),
      doc({ id: "recent", type: "devis", status: "envoye", updatedAt: 3 }),
      doc({
        id: "autre-bon",
        type: "devis",
        status: "envoye",
        workOrderId: "wo2",
        updatedAt: 99,
      }),
    ];
    expect(devisDuBon("wo1", docs)?.id).toBe("recent");
  });

  it("aucun devis utilisable", () => {
    expect(
      devisDuBon("wo1", [doc({ type: "devis", status: "brouillon" })]),
    ).toBeNull();
  });

  it("copie les lignes sans le poste du devis", () => {
    const d = doc({
      type: "devis",
      lignes: [
        ligne({ poste: 1 }),
        ligne({ code: "PE1", quantite: 3, poste: 2 }),
      ],
    });
    expect(lignesDepuisDevis(d)).toEqual([
      ligne({}),
      ligne({ code: "PE1", quantite: 3 }),
    ]);
  });

  it("ignore les lignes à quantité nulle", () => {
    const d = doc({ type: "devis", lignes: [ligne({ quantite: 0 })] });
    expect(lignesDepuisDevis(d)).toEqual([]);
  });
});

describe("lignes d'une nouvelle attestation", () => {
  const devis = doc({
    id: "d",
    type: "devis",
    status: "finalise",
    bpuId: "erilia-2027",
    lignes: [ligne({ poste: 1 })],
  });

  it("reprend les lignes et le BPU du devis du bon", () => {
    expect(lignesPourNouvelleAttestation("wo1", [devis])).toEqual({
      lignes: [ligne({})],
      bpuId: "erilia-2027",
    });
  });

  it("rien si une attestation du bon a déjà des lignes (pas deux fois)", () => {
    const deja = doc({ id: "a", lignes: [ligne({})] });
    expect(lignesPourNouvelleAttestation("wo1", [devis, deja])).toBeNull();
  });

  it("rien sans devis utilisable", () => {
    expect(lignesPourNouvelleAttestation("wo1", [])).toBeNull();
  });
});
