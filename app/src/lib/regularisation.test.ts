import {
  lignesChangees,
  lignesRegularisees,
  lireQuantiteSaisie,
} from "@/lib/regularisation";
import type { Bpu, ReportLine } from "@/types/models";

const bpu: Bpu = {
  id: "b",
  bailleur: "Bailleur test",
  nom: "BPU test",
  lignes: [
    {
      code: "SE3-25",
      designation: "Serrure de porte",
      unite: "U",
      prixHT: 233,
    },
    { code: "DEP-1", designation: "Déplacement", unite: "FOR", prixHT: 38 },
  ],
};
const lignes: ReportLine[] = [
  {
    code: "SE3-24",
    designation: "Ancienne serrure",
    quantite: 1,
    prixUnitaireHT: 180,
  },
  {
    code: "DEP-1",
    designation: "Déplacement",
    quantite: 1,
    prixUnitaireHT: 38,
  },
];

describe("régularisation d'un bon", () => {
  it("un nouveau code du BPU reprend sa désignation et son prix", () => {
    const r = lignesRegularisees(
      lignes,
      [
        { code: "se3-25", quantite: "1" },
        { code: "DEP-1", quantite: "1" },
      ],
      bpu,
    );
    expect(r[0]).toEqual({
      code: "SE3-25",
      designation: "Serrure de porte",
      unite: "U",
      quantite: 1,
      prixUnitaireHT: 233,
    });
    expect(r[1]).toEqual(lignes[1]);
    expect(lignesChangees(lignes, r)).toBe(true);
  });
  it("code absent du BPU : seul le code change ; quantité à virgule", () => {
    const r = lignesRegularisees(
      lignes,
      [{ code: "ZZ-9", quantite: "2,5" }],
      bpu,
    );
    expect(r[0]).toMatchObject({
      code: "ZZ-9",
      designation: "Ancienne serrure",
      quantite: 2.5,
      prixUnitaireHT: 180,
    });
    expect(lireQuantiteSaisie("abc")).toBeNull();
  });
  it("rien de changé", () => {
    const r = lignesRegularisees(
      lignes,
      lignes.map((l) => ({ code: l.code ?? "", quantite: "1" })),
      bpu,
    );
    expect(lignesChangees(lignes, r)).toBe(false);
  });
});
