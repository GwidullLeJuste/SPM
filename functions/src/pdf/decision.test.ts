import { readFileSync } from "node:fs";
import { join } from "node:path";

import { CHAMPS_PDF, cheminPdf, empreintePdf, estFinal, faireLePdf, placeDuJour, PDF_PAR_JOUR, type DocPdf } from "./decision";

const base: DocPdf = {
  type: "attestation",
  status: "finalise",
  numeroBon: "123",
  residence: "Les Pins",
  locataire: { nom: "Dupont Marie" } as DocPdf["locataire"],
  constat: "Fuite",
  lignes: [],
};

describe("empreintePdf", () => {
  it("ne dépend que des champs du PDF, pas de l'ordre des clés", () => {
    const e = empreintePdf(base);
    expect(empreintePdf({ ...base, status: "envoye", updatedAt: 5, pdfPath: "x", driveFileId: "d" } as DocPdf)).toBe(e);
    expect(empreintePdf({ lignes: [], constat: "Fuite", ...base })).toBe(e);
    expect(empreintePdf({ ...base, constat: "Fuite réparée" })).not.toBe(e);
    expect(empreintePdf({ ...base, photos: [{ kind: "apres", path: "reports/a/p.jpg" }] } as DocPdf)).not.toBe(e);
  });

  it("couvre tous les champs lus par les mises en page partagées", () => {
    const lus = new Set<string>();
    for (const f of ["attestation-pdf.ts", "devis-pdf.ts"]) {
      const src = readFileSync(join(__dirname, "../partage", f), "utf8");
      for (const m of src.matchAll(/\br\.([a-zA-Z]+)/g)) lus.add(m[1]);
    }
    expect([...lus].filter((c) => !(CHAMPS_PDF as readonly string[]).includes(c))).toEqual([]);
  });
});

describe("faireLePdf", () => {
  const brouillon = { ...base, status: "brouillon" };
  const e = empreintePdf(base);

  it("rien pour un brouillon, un document supprimé ou d'un autre type", () => {
    expect(faireLePdf(null, brouillon, null).faire).toBe(false);
    expect(faireLePdf(base, null, null).faire).toBe(false);
    expect(faireLePdf(null, { ...base, type: "autre" }, null).faire).toBe(false);
    expect(estFinal({ ...base, status: "envoye" })).toBe(true);
  });

  it("fait le PDF quand le document devient validé", () => {
    expect(faireLePdf(brouillon, base, null)).toEqual({ faire: true, empreinte: e });
  });

  it("idempotent : même empreinte que le dernier PDF fait = rien (nouvel essai, écriture de pdfPath)", () => {
    expect(faireLePdf(brouillon, base, { empreinte: e }).faire).toBe(false);
    expect(faireLePdf(base, { ...base, pdfPath: "reports/a/x.pdf" }, { empreinte: e }).faire).toBe(false);
    expect(faireLePdf(base, { ...base, driveFileId: "d" } as DocPdf, { empreinte: e }).faire).toBe(false);
  });

  it("refait le PDF quand le contenu validé change", () => {
    const apres = { ...base, constat: "Autre" };
    expect(faireLePdf(base, apres, { empreinte: e })).toEqual({ faire: true, empreinte: empreintePdf(apres) });
  });

  it("ancien PDF du téléphone (sans marqueur) : gardé tant que le contenu ne change pas", () => {
    const ancien = { ...base, pdfPath: "reports/a/x.pdf" };
    expect(faireLePdf(ancien, { ...ancien, status: "envoye" }, null).faire).toBe(false);
    expect(faireLePdf(ancien, { ...ancien, constat: "Autre" }, null).faire).toBe(true);
    // validé sans PDF (web) : fait
    expect(faireLePdf(base, base, null).faire).toBe(true);
  });
});

describe("limite du jour et chemin", () => {
  it("200 PDF par jour au plus", () => {
    expect(placeDuJour(undefined)).toBe(true);
    expect(placeDuJour(PDF_PAR_JOUR - 1)).toBe(true);
    expect(placeDuJour(PDF_PAR_JOUR)).toBe(false);
  });

  it("même nom que le téléphone, rangé sous le document", () => {
    expect(cheminPdf("abc", base)).toBe("reports/abc/Attestation - Dupont Marie.pdf");
    expect(cheminPdf("abc", { ...base, type: "devis", residence: "Les Pins", logement: "Logt 456" })).toBe(
      "reports/abc/Devis_Les_Pins_Logt_456_Dupont_Marie.pdf",
    );
    expect(cheminPdf("../x", base)).toBeNull();
    expect(cheminPdf("abc", { ...base, locataire: { nom: "../../etc" } as DocPdf["locataire"] })).toMatch(/^reports\/abc\/[^/]+\.pdf$/);
  });
});
