import { ESSAIS_GRATUITS, PDF_PAR_COMPTE, PDF_PAR_JOUR, type DocPdf, type Marqueur, type Reservation } from "./decision";
import { traiterDocument, type DepsPdf } from "./traitement";

/** Faux Firestore / Storage / Chromium en mémoire */
function monde(doc: DocPdf | null, faitsDuJour = 0) {
  const etat = {
    doc,
    marqueurs: new Map<string, Marqueur>(),
    faits: faitsDuJour,
    parCompte: new Map<string, number>(),
    fichiers: new Map<string, Buffer>(),
    rendus: 0,
    cheminsPoses: 0,
    avertis: [] as string[],
  };
  const deps: DepsPdf = {
    jour: "2026-12-17",
    lireDoc: async () => etat.doc,
    transaction: async (id, _jour, compte, decider: (m: Marqueur, f: number | undefined, fc: number | undefined) => Reservation) => {
      const r = decider(etat.marqueurs.get(id) ?? null, etat.faits, etat.parCompte.get(compte));
      if (r.faire) etat.marqueurs.set(id, { ...etat.marqueurs.get(id), essai: r.essai });
      if (r.faire && r.compter) {
        etat.faits++;
        etat.parCompte.set(compte, (etat.parCompte.get(compte) ?? 0) + 1);
      }
      return r;
    },
    html: async (_id, d) => `<p>${d.constat}</p>`,
    rendre: async (html) => {
      etat.rendus++;
      return Buffer.from(`%PDF ${html}`);
    },
    ecrirePdf: async (chemin, pdf) => void etat.fichiers.set(chemin, pdf),
    poserChemin: async (_id, chemin) => {
      etat.cheminsPoses++;
      etat.doc = { ...etat.doc, pdfPath: chemin };
    },
    poserMarqueur: async (id, m) => void etat.marqueurs.set(id, m),
    log: { info: () => undefined, warn: (m) => void etat.avertis.push(m) },
  };
  return { etat, deps };
}

const valide: DocPdf = {
  type: "attestation",
  status: "finalise",
  numeroBon: "9",
  constat: "Fuite",
  locataire: { nom: "Dupont" } as DocPdf["locataire"],
};
const brouillon = { ...valide, status: "brouillon" };

describe("traiterDocument", () => {
  it("prix seul changé par le connecteur : PDF refait", async () => {
    const { etat, deps } = monde({ ...valide, updatedAt: 1 });
    await traiterDocument(deps, "a", brouillon, valide);
    const ligne = { code: "A", designation: "x", quantite: 1 };
    etat.doc = { ...etat.doc, updatedAt: 2, lignes: [{ ...ligne, prixUnitaireHT: 9 }] };
    // L'événement ne porte aucun prix : avant et après s'y ressemblent
    const vu = { ...valide, lignes: [ligne] } as unknown as DocPdf;
    expect(await traiterDocument(deps, "a", { ...vu, updatedAt: 1 }, { ...vu, updatedAt: 2 }, "serveur")).toBe("fait");
  });

  it("brouillon : rien, sans lecture ni rendu", async () => {
    const { etat, deps } = monde(brouillon);
    expect(await traiterDocument(deps, "a", null, brouillon)).toBe("rien");
    expect(etat.rendus).toBe(0);
  });

  it("validation : un PDF au nom du téléphone, pdfPath posé, puis rien sur sa propre écriture", async () => {
    const { etat, deps } = monde(valide);
    expect(await traiterDocument(deps, "a", brouillon, valide)).toBe("fait");
    expect([...etat.fichiers.keys()]).toEqual(["reports/a/Attestation - Dupont.pdf"]);
    expect(etat.doc?.pdfPath).toBe("reports/a/Attestation - Dupont.pdf");
    // Événement de l'écriture de pdfPath, puis même événement relancé : aucun nouveau rendu
    expect(await traiterDocument(deps, "a", valide, etat.doc)).toBe("rien");
    expect(await traiterDocument(deps, "a", brouillon, valide)).toBe("rien");
    expect(etat.rendus).toBe(1);
    expect(etat.faits).toBe(1);
  });

  it("contenu validé modifié : refait au même chemin, pdfPath non réécrit", async () => {
    const { etat, deps } = monde(valide);
    await traiterDocument(deps, "a", brouillon, valide);
    const modifie = { ...etat.doc, constat: "Fuite réparée" };
    etat.doc = modifie;
    expect(await traiterDocument(deps, "a", valide, modifie)).toBe("fait");
    expect(etat.rendus).toBe(2);
    expect(etat.cheminsPoses).toBe(1);
    expect(etat.fichiers.get("reports/a/Attestation - Dupont.pdf")?.toString()).toContain("Fuite réparée");
    // Changement de statut seul (envoyé) : rien
    etat.doc = { ...modifie, status: "envoye" };
    expect(await traiterDocument(deps, "a", modifie, etat.doc)).toBe("rien");
    expect(etat.rendus).toBe(2);
  });

  it("limite du jour atteinte : rien, avertissement", async () => {
    const { etat, deps } = monde(valide, PDF_PAR_JOUR);
    expect(await traiterDocument(deps, "a", brouillon, valide)).toBe("plein");
    expect(etat.rendus).toBe(0);
    expect(etat.avertis[0]).toMatch(/limite du jour atteinte/);
  });

  it("rendu en panne : marqueur non posé, un nouvel essai refait le PDF", async () => {
    const { etat, deps } = monde(valide);
    const vrai = deps.rendre;
    deps.rendre = async () => {
      throw new Error("chromium");
    };
    await expect(traiterDocument(deps, "a", brouillon, valide)).rejects.toThrow("chromium");
    deps.rendre = vrai;
    expect(await traiterDocument(deps, "a", brouillon, valide)).toBe("fait");
  });

  it("N5 : les nouveaux essais d'un PDF raté ne reprennent pas de place, trois au plus", async () => {
    const { etat, deps } = monde(valide);
    deps.rendre = async () => {
      throw new Error("chromium");
    };
    const essayer = () => expect(traiterDocument(deps, "a", brouillon, valide, "O")).rejects.toThrow("chromium");
    for (let i = 0; i < 1 + ESSAIS_GRATUITS; i++) await essayer();
    expect(etat.faits).toBe(1);
    // Au-delà, une place de plus : un document qui échoue toujours ne tourne pas sans fin
    await essayer();
    expect(etat.faits).toBe(2);
    expect(etat.parCompte.get("O")).toBe(2);
  });

  it("document repassé en brouillon entre-temps : rien", async () => {
    const { etat, deps } = monde(brouillon);
    expect(await traiterDocument(deps, "a", null, valide)).toBe("rien");
    expect(etat.rendus).toBe(0);
  });
});

describe("limite par personne", () => {
  it("une personne qui a fait sa part du jour n'en fait plus, les autres si", async () => {
    const { etat, deps } = monde(valide);
    etat.parCompte.set("O", PDF_PAR_COMPTE);
    expect(await traiterDocument(deps, "a", brouillon, valide, "O")).toBe("plein");
    expect(etat.rendus).toBe(0);
    expect(await traiterDocument(deps, "a", brouillon, valide, "S")).toBe("fait");
    expect(etat.parCompte.get("S")).toBe(1);
  });
});

describe("écriture du serveur", () => {
  it("qui ne change pas le PDF : rien (le PDF est compté à la personne, sur son propre évènement)", async () => {
    const { etat, deps } = monde({ ...valide, constat: "Nouveau" });
    const avant = { ...valide, pdfPath: "x" };
    const apres = { ...valide, pdfPath: "x", drivePdfMd5: "m" };
    expect(await traiterDocument(deps, "a", avant, apres, "serveur")).toBe("rien");
    expect(etat.rendus).toBe(0);
  });
});
