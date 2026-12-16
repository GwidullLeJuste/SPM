import { strFromU8, unzipSync } from "fflate";

import { journeeNormale } from "./heures";
import {
  debutExercice,
  depuisBase64,
  ecrireCase,
  fichierDecompte,
  nomFichierDecompte,
  serieExcel,
  versBase64,
} from "./heures-excel";
import { MODELE_DECOMPTE_XLSX } from "./heures-modele";

const modele = depuisBase64(MODELE_DECOMPTE_XLSX);

function feuilles(b: Uint8Array) {
  const f = unzipSync(b);
  return Object.fromEntries(
    Object.entries(f).map(([k, v]) => [k, strFromU8(v)]),
  );
}

/** Le XML sans le contenu des cases : ce qui doit rester identique au modèle */
const forme = (xml: string) =>
  xml.replace(
    /<c r="([A-Z]+\d+)"([^>]*?)(\/>|>[\s\S]*?<\/c>)/g,
    (_, r, a) =>
      `<c ${r}${a.replace(/\s+t="[^"]*"/, "").replace(/\s*\/$/, "")}>`,
  );

describe("export Excel des heures", () => {
  it("base64 aller-retour", () => {
    const b = new Uint8Array([0, 1, 2, 250, 251, 255, 7]);
    expect(depuisBase64(versBase64(b))).toEqual(b);
  });

  it("écrit une case sans toucher son style", () => {
    const x =
      '<row><c r="C13" s="15"/><c r="I13" s="16" t="str"><f t="shared" si="0"/><v/></c></row>';
    const y = ecrireCase(ecrireCase(x, "C13", { nombre: 0.5 }), "I13", {
      resultat: 0.25,
    });
    expect(y).toBe(
      '<row><c r="C13" s="15"><v>0.5</v></c><c r="I13" s="16"><f t="shared" si="0"/><v>0.25</v></c></row>',
    );
  });

  it("remplit le décompte sans changer la mise en page", () => {
    const jours: Record<string, { plages: { debut: string; fin: string }[] }> =
      {};
    for (const d of ["14", "15", "16", "17", "18"])
      jours[`2026-12-${d}`] = { plages: journeeNormale(`2026-12-${d}`) };
    jours["2026-12-16"] = { plages: [{ debut: "07:00", fin: "15:00" }] }; // sans pause
    const b = fichierDecompte(
      {
        uid: "u",
        nom: "Ludwig",
        etablissement: "SPM",
        semaines: [
          {
            id: "u_2026-12-14",
            uid: "u",
            lundi: "2026-12-14",
            jours,
            statut: "signee",
            signeLe: new Date(2026, 11, 18, 17).getTime(),
            createdAt: 0,
            updatedAt: 0,
          },
        ],
        absences: [
          { uid: "u", du: "2026-12-21", au: "2026-12-23", motif: "conges" },
        ],
      },
      2026,
      12,
      modele,
    );
    const avant = feuilles(modele);
    const apres = feuilles(b);
    expect(Object.keys(apres)).toEqual(Object.keys(avant));
    for (const k of Object.keys(avant)) {
      if (
        k.startsWith("xl/worksheets/sheet") &&
        k !== "xl/worksheets/sheet13.xml"
      )
        expect(forme(apres[k])).toBe(forme(avant[k]));
      else if (k !== "xl/workbook.xml") expect(apres[k]).toBe(avant[k]);
    }
    const dec = apres["xl/worksheets/sheet3.xml"];
    expect(dec).toContain(
      '<c r="D5" s="7" t="inlineStr"><is><t xml:space="preserve">Ludwig</t></is></c>',
    );
    // Lundi 14/12 = ligne 26 : 08:00, 12:00, 14:00, 18:00
    expect(dec).toContain('<c r="C26" s="15"><v>0.3333333333333333</v></c>');
    expect(dec).toContain('<c r="H26" s="15"><v>0.75</v></c>');
    // Mercredi 16 sans pause : D et E vides
    expect(dec).toContain('<c r="D28" s="15"/>');
    expect(dec).toMatch(
      /<c r="J33" s="14" t="inlineStr"><is><t xml:space="preserve">Congés<\/t>/,
    );
    expect(dec).toContain("Signée le 18/12/2026");
    expect(dec).toContain(`<c r="A13" s="13"><f>`);
    expect(serieExcel(2026, 12, 1)).toBe(46357);
    expect(apres["xl/workbook.xml"]).toContain('fullCalcOnLoad="1"');
  });

  it("autre exercice : onglets renommés, année des feuilles changée", () => {
    const b = fichierDecompte(
      { uid: "u", nom: "X", etablissement: "SPM", semaines: [], absences: [] },
      2028,
      3,
      modele,
    );
    const f = feuilles(b);
    expect(f["xl/workbook.xml"]).toContain('name="Oct 2027"');
    expect(f["xl/workbook.xml"]).toContain('name="Mars 2028"');
    expect(f["xl/workbook.xml"]).not.toContain("2026");
    expect(debutExercice(2028, 3)).toBe(2027);
    expect(nomFichierDecompte("Ludwig", 2026, 12)).toBe(
      "Heures Ludwig 2026-2027.xlsx",
    );
  });
});
