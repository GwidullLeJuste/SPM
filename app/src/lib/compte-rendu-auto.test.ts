import type { ReportLine } from "@/types/models";

import {
  appliquerControle,
  cleModeleCR,
  compteRenduAuto,
  modelePour,
  versModeleCR,
  controlesCodes,
  corrigeable,
} from "./compte-rendu-auto";

const L = (
  code: string,
  prix: number,
  quantite = 1,
  designation = code,
): ReportLine => ({ code, designation, quantite, prixUnitaireHT: prix });

const nouveau = { id: "erilia-2027", nom: "Nouveau BPU 2027" };
const ancien = { id: "erilia-ancien", nom: "Ancien BPU" };
const bpu = {
  lignes: [
    {
      code: "SE1-4",
      designation: "Déplacement sur site",
      unite: "FOR",
      prixHT: 41,
    },
    {
      code: "ME2-7",
      designation: "Révision d'un volet",
      unite: "FOR",
      prixHT: 102,
    },
    {
      code: "ME2-6",
      designation: "Révision d'un ouvrant",
      unite: "FOR",
      prixHT: 86,
    },
  ],
};

describe("compteRenduAuto", () => {
  it("lames + remise en jeu : fournitures, remise en jeu, essais, graissage, nettoyage", () => {
    const t = compteRenduAuto({
      lignes: [L("ME2-7", 102), L("ME5-71", 89, 3)],
      objet: "le volet roulant de la chambre",
    });
    const lignes = t.split("\n");
    expect(lignes[0]).toBe("Intervention sur le volet roulant de la chambre.");
    const i = (s: string) => lignes.findIndex((x) => x.includes(s));
    expect(i("Ouverture du coffre")).toBeGreaterThan(0);
    expect(i("3 lames PVC endommagées")).toBeGreaterThan(
      i("Ouverture du coffre"),
    );
    expect(i("Remise en jeu du volet roulant")).toBeGreaterThan(
      i("3 lames PVC"),
    );
    expect(i("Essais de fonctionnement en montée")).toBeGreaterThan(
      i("Refixation du coffre"),
    );
    expect(i("Graissage complet du volet roulant")).toBe(lignes.length - 4);
    expect(lignes[lignes.length - 3]).toBe(
      "- Nettoyage de la zone d'intervention avant le départ.",
    );
    expect(t.endsWith("Intervention terminée, sans réserve.")).toBe(true);
  });

  it("singulier, déplacement sans texte, objet manquant", () => {
    const t = compteRenduAuto({
      lignes: [L("ME5-71", 89), L("SE1-4", 41)],
    });
    expect(t).toContain("Intervention sur ………");
    expect(t).toContain("Remplacement de 1 lame PVC endommagée du tablier.");
    expect(t).not.toMatch(/Déplacement/);
  });

  it("code inconnu : la désignation du BPU ; intervention à reprendre", () => {
    const t = compteRenduAuto({
      lignes: [L("XX9", 10, 1, "Fourniture et pose d'un truc")],
      objet: "la porte du local",
      etatIntervention: "a_reprendre",
      resteAFaire: "commander la pièce.",
    });
    expect(t).toContain("- Fourniture et pose d'un truc.");
    expect(t).toContain("Graissage complet des parties mobiles.");
    expect(t).toContain("Intervention à reprendre : commander la pièce.");
  });

  it("objet du bon en minuscule, sauf les sigles", () => {
    expect(
      compteRenduAuto({ lignes: [], objet: "Poignée porte-fenêtre arrachée" }),
    ).toMatch(/^Intervention sur poignée porte-fenêtre arrachée\./);
    expect(compteRenduAuto({ lignes: [], objet: "VR chambre" })).toMatch(
      /^Intervention sur VR chambre\./,
    );
  });

  it("poignée au féminin", () => {
    expect(compteRenduAuto({ lignes: [L("SE3-13", 47)] })).toContain(
      "Dépose de l'ancienne poignée, fourniture et pose d'une poignée neuve.",
    );
  });

  it("stop-park : texte type", () => {
    const t = compteRenduAuto({
      lignes: [
        L("PNOU", 269, 1, "Prix nouveau – Fourniture et pose d'un stop-park"),
        L("SE1-1", 54, 2),
      ],
    });
    expect(t).toContain("scellement chimique");
  });
});

describe("controlesCodes", () => {
  const ids = (ls: ReportLine[], b = nouveau) =>
    controlesCodes(ls, "Erilia", b).map((c) => c.id);

  it("hors Erilia : rien", () => {
    expect(controlesCodes([L("ME5-71", 89)], "CDC Habitat")).toEqual([]);
  });

  it("lames sans remise en jeu, et déplacement à ajouter", () => {
    const c = controlesCodes([L("ME5-71", 89)], "Erilia", nouveau);
    expect(c.map((x) => x.id)).toEqual(["lames", "deplacement"]);
    expect(c[1].ajouter?.code).toBe("SE1-4");
  });

  it("crémone : remise en jeu par crémone (ancien BPU : SE2-5, ME1-4)", () => {
    const c = controlesCodes([L("SE3-16", 94, 2)], "Erilia", ancien);
    expect(c[0]).toMatchObject({
      id: "cremone",
      ajouter: { code: "SE2-5", quantite: 2 },
    });
    expect(c[1].ajouter?.code).toBe("ME1-4");
    // Schüco : SE2-C, pas de remise en jeu demandée
    expect(ids([L("SE2-C", 259), L("SE3-16", 109), L("SE2-8", 41, 6)])).toEqual(
      [],
    );
  });

  it("remise en jeu + heures, tablier + ME2-7, Fichet, télécommande", () => {
    expect(ids([L("SE2-5", 94, 2.31), L("SE2-A", 101)])).toContain("heures");
    expect(ids([L("ME5-26", 765), L("ME2-7", 102)])).toEqual(["tablier"]);
    expect(ids([L("SE5-10", 580)])).toEqual(["fichet"]);
    expect(ids([L("ME5-13", 385), L("ME5-14", 71)])).toEqual(["telecommande"]);
  });

  it("déplacement : retiré au-dessus de 300 €, jamais pour une entrée d'air", () => {
    expect(ids([L("ME5-71", 89, 3), L("ME2-7", 102), L("SE1-4", 41)])).toEqual([
      "deplacement",
    ]);
    expect(ids([L("ME2-3", 56), L("SE1-4", 41)])).toEqual(["deplacement"]);
    expect(ids([L("ME2-3", 56)])).toEqual([]);
    expect(ids([L("ME2-7", 102), L("SE1-4", 41)])).toEqual([]);
  });

  it("corrections", () => {
    const ls = [L("ME5-71", 89)];
    const [lames, dep] = controlesCodes(ls, "Erilia", nouveau);
    expect(corrigeable(lames, ls, bpu)).toBe(true);
    const apres = appliquerControle(ls, lames, bpu);
    expect(apres.map((l) => l.code)).toEqual(["ME5-71", "ME2-7"]);
    expect(appliquerControle(apres, dep, bpu).map((l) => l.code)).toEqual([
      "ME5-71",
      "ME2-7",
      "SE1-4",
    ]);
    const tablier = controlesCodes(
      [L("ME5-26", 765), L("ME2-7", 102)],
      "Erilia",
      nouveau,
    )[0];
    expect(
      appliquerControle([L("ME5-26", 765), L("ME2-7", 102)], tablier, bpu).map(
        (l) => l.code,
      ),
    ).toEqual(["ME5-26"]);
    expect(
      corrigeable({ id: "x", message: "", ajouter: { code: "ZZ" } }, [], bpu),
    ).toBe(false);
  });
});

describe("compte-rendu corrigé par le bureau (modèle)", () => {
  it("clé : bailleur + codes triés, sans déplacement ni doublon", () => {
    expect(
      cleModeleCR("Erilia", [
        L("ME5-71", 89),
        L("SE1-4", 41),
        L("ME2-7", 102),
        L("ME5-71", 89),
      ]),
    ).toEqual({ id: "erilia__ME2-7+ME5-71", codes: ["ME2-7", "ME5-71"] });
    expect(cleModeleCR("Erilia", [L("SE1-4", 41)])).toBeNull();
    expect(cleModeleCR("Erilia", [L("", 10, 1, "Pièce libre")])).toBeNull();
  });

  it("le texte corrigé resert sur un autre bon avec son objet et sa fin", () => {
    const a = {
      lignes: [L("ME2-7", 102)],
      objet: "Volet roulant de la chambre",
    };
    const corrige = compteRenduAuto(a).replace(
      "Graissage complet",
      "Contrôle de la sangle. Graissage complet",
    );
    const texte = versModeleCR(corrige, a);
    expect(texte).toContain("{objet}");
    expect(texte.endsWith("{fin}")).toBe(true);
    const modele = {
      id: "erilia__ME2-7",
      bailleur: "Erilia",
      codes: ["ME2-7"],
      texte,
      majLe: 1,
      majPar: "u",
      majParNom: "Samantha",
    };
    const b = {
      lignes: [L("SE1-4", 41), L("ME2-7", 102)],
      objet: "volet du séjour",
      etatIntervention: "a_reprendre" as const,
      resteAFaire: "commander une sangle",
    };
    const m = modelePour("erilia", b.lignes, [modele]);
    expect(m).toBe(modele);
    const t = compteRenduAuto(b, m);
    expect(t.split("\n")[0]).toBe("Intervention sur volet du séjour.");
    expect(t).toContain("Contrôle de la sangle.");
    expect(t.endsWith("Intervention à reprendre : commander une sangle.")).toBe(
      true,
    );
    expect(modelePour("CDC Habitat", b.lignes, [modele])).toBeNull();
  });
});
