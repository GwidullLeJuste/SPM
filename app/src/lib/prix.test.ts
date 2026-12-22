import {
  avecPrix,
  bpuAvecPrix,
  clesPrix,
  prixDesLignes,
  prixManquants,
  sansPrix,
  separerBpu,
} from "./prix";

const lignes = [
  { code: "ME2-7", designation: "Serrure", quantite: 2, prixUnitaireHT: 50 },
  { code: "ME2-7", designation: "Serrure", quantite: 1, prixUnitaireHT: 40 },
  { designation: "Déplacement", quantite: 1, prixUnitaireHT: 10 },
];
const doc = { constat: "x", tauxTVA: 10, lignes, totalHT: 150, totalTTC: 165 };

describe("prix rangés à part", () => {
  it("aucun prix ne reste dans le document lu par tous", () => {
    expect(JSON.stringify(sansPrix(doc))).not.toMatch(/prix|total|50|40/i);
    expect(sansPrix({ constat: "x" })).toEqual({ constat: "x" });
  });

  it("aller et retour : mêmes prix et mêmes totaux", () => {
    expect(avecPrix(sansPrix(doc), prixDesLignes(lignes))).toEqual(doc);
  });

  it("même code deux fois : deux clés", () => {
    expect(clesPrix(lignes)).toEqual(["ME2-7#0", "ME2-7#1", "Déplacement#0"]);
  });

  it("un prix écrit dans le document lui-même (téléphone truqué) est ignoré", () => {
    expect(avecPrix(doc, null).totalHT).toBe(0);
  });

  it("ligne d'un technicien : prix du BPU ; prix choisi par le bureau gardé", () => {
    const tarif = { "ME2-7#0": 60 };
    expect(prixManquants(sansPrix(doc), { "ME2-7#0": 50 }, tarif)).toEqual({ "ME2-7#1": 60 });
    expect(prixManquants(sansPrix(doc), prixDesLignes(lignes), tarif)).toBeNull();
    expect(avecPrix(sansPrix(doc), { "ME2-7#0": 50 }, tarif).totalHT).toBe(160);
  });

  it("prix pas encore posé au serveur : le 0 affiché n'est pas enregistré, un vrai 0 l'est", () => {
    const l = [{ code: "A", prixUnitaireHT: 0 }, { code: "B", prixUnitaireHT: 0 }];
    expect(prixDesLignes(l, { lignes: [{ code: "A" }], prix: null })).toEqual({ "B#0": 0 });
    expect(prixDesLignes(l, { lignes: l, prix: { "A#0": 5, "B#0": 6 } })).toEqual({ "A#0": 0, "B#0": 0 });
  });

  it("BPU : lignes sans prix, puis réunies pour le bureau", () => {
    const bpu = { id: "e", lignes: [{ code: "A", prixHT: 12 }, { code: "M", prixHT: null, pourcent: 5 }] };
    const s = separerBpu(bpu);
    expect(JSON.stringify(s.bpu)).not.toMatch(/prixHT|pourcent/);
    expect(bpuAvecPrix(s.bpu, s.prix)).toEqual(bpu);
    expect(bpuAvecPrix(s.bpu, null).lignes[0].prixHT).toBeNull();
  });
});
