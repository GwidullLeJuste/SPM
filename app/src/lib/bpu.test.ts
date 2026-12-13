import type { Bpu } from "@/types/models";

import { agenceOf, bpuPourBon, lineFromBpu, searchBpu } from "./bpu";

const bpus: Bpu[] = [
  { id: "erilia-ancien", bailleur: "Erilia", nom: "Ancien BPU", lignes: [] },
  {
    id: "erilia-2027",
    bailleur: "Erilia",
    nom: "Nouveau BPU 2027",
    lignes: [],
  },
  { id: "batigere", bailleur: "Batigère", nom: "BPU Batigère", lignes: [] },
];

const lignes = [
  {
    code: "ME5-10",
    designation: "Fourniture et pose d'un treuil de volet roulant",
    unite: "U",
    prixHT: 120,
  },
  {
    code: "ME5-11",
    designation: "Fourniture et pose d'une manivelle",
    unite: "U",
    prixHT: 45,
  },
  {
    code: "ME2-7",
    designation: "Révision d'un volet",
    unite: "FOR",
    prixHT: 100,
  },
];

describe("BPU", () => {
  it("agence et choix du BPU", () => {
    expect(agenceOf({ sub: "Erilia Agence Cannes · Gest. X" })).toBe("Cannes");
    expect(agenceOf({ sub: "Erilia" })).toBeNull();
    expect(bpuPourBon("Erilia", "Cannes", bpus)?.id).toBe("erilia-2027");
    expect(bpuPourBon("Erilia", null, bpus)?.id).toBe("erilia-2027");
    expect(bpuPourBon("Erilia", "Azur Esterel", bpus)?.id).toBe(
      "erilia-ancien",
    );
    expect(bpuPourBon("batigere", null, bpus)?.id).toBe("batigere");
    expect(bpuPourBon("CDC Habitat", null, bpus)).toBeNull();
  });

  it("recherche par code ou par mots", () => {
    expect(searchBpu(lignes, "treuil").map((l) => l.code)).toEqual(["ME5-10"]);
    expect(searchBpu(lignes, "me5-1").map((l) => l.code)).toEqual([
      "ME5-10",
      "ME5-11",
    ]);
    expect(searchBpu(lignes, "ME2-7")[0].code).toBe("ME2-7");
    expect(searchBpu(lignes, "revision volet").map((l) => l.code)).toEqual([
      "ME2-7",
    ]);
    expect(lineFromBpu(lignes[0])).toEqual({
      code: "ME5-10",
      designation: "Fourniture et pose d'un treuil de volet roulant",
      quantite: 1,
      unite: "U",
      prixUnitaireHT: 120,
    });
  });
});
